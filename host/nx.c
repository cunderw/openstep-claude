/* nx.c: native helpers for the Node compatibility layer ("nx" module).
 *
 * TCP connect and name lookup, TLS 1.2 client (BearSSL engine driven from JavaScript),
 * hashes and HMAC, random bytes, and a few file and system calls that quickjs-libc does
 * not provide. Builds on macOS (development) and on OPENSTEP 4.2 (target).
 */
#include <errno.h>
#include <fcntl.h>
#include <netdb.h>
#include <pwd.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <sys/types.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/time.h>
#include <netinet/in.h>
#include <arpa/inet.h>
#ifndef __NeXT__
#include <netinet/tcp.h>
#include <sys/utsname.h>
#else
#define TCP_NODELAY 0x01
#ifndef htons
#define htons(x) __builtin_bswap16(x)
#endif
#ifndef ntohs
#define ntohs(x) __builtin_bswap16(x)
#endif
#endif

#include "quickjs.h"
#include "bearssl.h"
#include "trust_anchors.h"

#define countof(a) (sizeof(a) / sizeof((a)[0]))

/* Node-style error name for an errno value. */
static const char *errno_code(int e)
{
    switch (e) {
    case EBADF: return "EBADF";
    case EPIPE: return "EPIPE";
    case EINVAL: return "EINVAL";
    case ECONNRESET: return "ECONNRESET";
    case ECONNREFUSED: return "ECONNREFUSED";
    case ECONNABORTED: return "ECONNABORTED";
    case ETIMEDOUT: return "ETIMEDOUT";
    case EHOSTUNREACH: return "EHOSTUNREACH";
    case ENETUNREACH: return "ENETUNREACH";
    case ENETDOWN: return "ENETDOWN";
    case EADDRINUSE: return "EADDRINUSE";
    case EADDRNOTAVAIL: return "EADDRNOTAVAIL";
    case ENOTCONN: return "ENOTCONN";
    case EMFILE: return "EMFILE";
    case ENOBUFS: return "ENOBUFS";
    default: return NULL;
    }
}

/* Throws a catchable Error {message: "SYSCALL CODE", code, errno, syscall}.
 * Never use JS_ThrowInternalError here: quickjs-ng makes every InternalError
 * uncatchable, so JavaScript try/catch cannot see it and the process exits. */
static JSValue throw_sys(JSContext *ctx, const char *syscall, int err, const char *code)
{
    char cbuf[16];
    JSValue e = JS_NewError(ctx);
    if (JS_IsException(e)) return e;
    if (!code) code = errno_code(err);
    if (!code) { snprintf(cbuf, sizeof cbuf, "E%d", err); code = cbuf; }
    {
        char msg[128];
        snprintf(msg, sizeof msg, "%s %s", syscall, code);
        JS_DefinePropertyValueStr(ctx, e, "message", JS_NewString(ctx, msg),
                                  JS_PROP_WRITABLE | JS_PROP_CONFIGURABLE);
    }
    JS_SetPropertyStr(ctx, e, "code", JS_NewString(ctx, code));
    JS_SetPropertyStr(ctx, e, "errno", JS_NewInt32(ctx, err ? -err : 0));
    JS_SetPropertyStr(ctx, e, "syscall", JS_NewString(ctx, syscall));
    return JS_Throw(ctx, e);
}

static JSValue throw_errno(JSContext *ctx, const char *syscall)
{
    return throw_sys(ctx, syscall, errno, NULL);
}

static uint8_t *get_bytes(JSContext *ctx, JSValueConst v, size_t *len)
{
    size_t off, n, bpe;
    JSValue ab;
    uint8_t *p = JS_GetArrayBuffer(ctx, len, v);
    if (p)
        return p;
    JS_FreeValue(ctx, JS_GetException(ctx));
    ab = JS_GetTypedArrayBuffer(ctx, v, &off, &n, &bpe);
    if (JS_IsException(ab))
        return NULL;
    p = JS_GetArrayBuffer(ctx, len, ab);
    JS_FreeValue(ctx, ab);
    if (!p)
        return NULL;
    *len = n;
    return p + off;
}

/* ---------------- random ---------------- */

static br_hmac_drbg_context drbg;
static int drbg_ready;

static void drbg_init(void)
{
    unsigned char seed[64];
    size_t got = 0;
    int fd = open("/dev/urandom", O_RDONLY);
    if (fd < 0)
        fd = open("/dev/random", O_RDONLY);
    if (fd >= 0) {
        ssize_t r = read(fd, seed, sizeof seed);
        if (r > 0) got = (size_t)r;
        close(fd);
    }
    br_hmac_drbg_init(&drbg, &br_sha256_vtable, seed, got);
    /* Mix in timing jitter. OPENSTEP has no kernel random device. */
    {
        int i;
        for (i = 0; i < 256; i++) {
            struct timeval tv;
            volatile unsigned x = 0;
            unsigned j, k = (unsigned)i * 7 + 13;
            gettimeofday(&tv, NULL);
            for (j = 0; j < k; j++) x += j * j;
            tv.tv_usec ^= (long)x ^ (long)getpid() << 8;
            br_hmac_drbg_update(&drbg, &tv, sizeof tv);
        }
    }
    /* Persistent seed file: mixed in at start, replaced with fresh output at once, so
       consecutive runs never reuse a seed. Created from the Mac's random device at install. */
    {
        const char *home = getenv("HOME");
        char path[1024];
        unsigned char fs[64];
        if (home && strlen(home) < sizeof path - 32) {
            int f;
            sprintf(path, "%s/.nxnode-seed", home);
            f = open(path, O_RDONLY);
            if (f >= 0) {
                ssize_t r = read(f, fs, sizeof fs);
                if (r > 0) br_hmac_drbg_update(&drbg, fs, (size_t)r);
                close(f);
            }
            br_hmac_drbg_generate(&drbg, fs, sizeof fs);
            f = open(path, O_WRONLY | O_CREAT | O_TRUNC, 0600);
            if (f >= 0) {
                write(f, fs, sizeof fs);
                close(f);
            }
        }
    }
    drbg_ready = 1;
}

static void random_fill(void *p, size_t n)
{
    if (!drbg_ready)
        drbg_init();
    br_hmac_drbg_generate(&drbg, p, n);
}

static JSValue nx_randomBytes(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    uint32_t n;
    uint8_t *buf;
    JSValue r;
    if (JS_ToUint32(ctx, &n, argv[0]))
        return JS_EXCEPTION;
    buf = js_malloc(ctx, n ? n : 1);
    if (!buf) return JS_EXCEPTION;
    random_fill(buf, n);
    r = JS_NewArrayBufferCopy(ctx, buf, n);
    js_free(ctx, buf);
    return r;
}

/* ---------------- hashes ---------------- */

typedef struct {
    int hmac;
    br_hash_compat_context h;
    br_hmac_key_context hk;
    br_hmac_context hc;
    const br_hash_class *cls;
} NXHash;

static JSClassID nx_hash_class_id;

static void nx_hash_finalizer(JSRuntime *rt, JSValue val)
{
    js_free_rt(rt, JS_GetOpaque(val, nx_hash_class_id));
}

static const br_hash_class *hash_by_name(const char *n)
{
    if (!strcmp(n, "md5")) return &br_md5_vtable;
    if (!strcmp(n, "sha1")) return &br_sha1_vtable;
    if (!strcmp(n, "sha224")) return &br_sha224_vtable;
    if (!strcmp(n, "sha256")) return &br_sha256_vtable;
    if (!strcmp(n, "sha384")) return &br_sha384_vtable;
    if (!strcmp(n, "sha512")) return &br_sha512_vtable;
    return NULL;
}

/* hashNew(alg[, hmacKey]) */
static JSValue nx_hashNew(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    const char *alg = JS_ToCString(ctx, argv[0]);
    const br_hash_class *cls;
    NXHash *h;
    JSValue obj;
    if (!alg) return JS_EXCEPTION;
    cls = hash_by_name(alg);
    JS_FreeCString(ctx, alg);
    if (!cls) return JS_ThrowTypeError(ctx, "unsupported hash");
    h = js_mallocz(ctx, sizeof *h);
    if (!h) return JS_EXCEPTION;
    h->cls = cls;
    if (argc > 1 && !JS_IsUndefined(argv[1])) {
        size_t kl;
        uint8_t *k = get_bytes(ctx, argv[1], &kl);
        if (!k) { js_free(ctx, h); return JS_EXCEPTION; }
        h->hmac = 1;
        br_hmac_key_init(&h->hk, cls, k, kl);
        br_hmac_init(&h->hc, &h->hk, 0);
    } else {
        cls->init(&h->h.vtable);
    }
    obj = JS_NewObjectClass(ctx, nx_hash_class_id);
    if (JS_IsException(obj)) { js_free(ctx, h); return obj; }
    JS_SetOpaque(obj, h);
    return obj;
}

static JSValue nx_hashUpdate(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    NXHash *h = JS_GetOpaque2(ctx, argv[0], nx_hash_class_id);
    size_t n;
    uint8_t *p;
    if (!h) return JS_EXCEPTION;
    p = get_bytes(ctx, argv[1], &n);
    if (!p) return JS_EXCEPTION;
    if (h->hmac) br_hmac_update(&h->hc, p, n);
    else h->cls->update(&h->h.vtable, p, n);
    return JS_UNDEFINED;
}

static JSValue nx_hashDigest(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    NXHash *h = JS_GetOpaque2(ctx, argv[0], nx_hash_class_id);
    unsigned char out[64];
    size_t n;
    if (!h) return JS_EXCEPTION;
    if (h->hmac) {
        n = br_hmac_out(&h->hc, out);
    } else {
        h->cls->out(&h->h.vtable, out);
        n = (h->cls->desc >> BR_HASHDESC_OUT_OFF) & BR_HASHDESC_OUT_MASK;
    }
    return JS_NewArrayBufferCopy(ctx, out, n);
}

/* ---------------- networking ---------------- */

static JSValue nx_resolve(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    const char *host = JS_ToCString(ctx, argv[0]);
    struct hostent *he;
    JSValue arr;
    int i;
    if (!host) return JS_EXCEPTION;
    he = gethostbyname(host);
    JS_FreeCString(ctx, host);
    if (!he || he->h_addrtype != AF_INET)
        return throw_sys(ctx, "getaddrinfo", 0, "ENOTFOUND");
    arr = JS_NewArray(ctx);
    for (i = 0; he->h_addr_list[i]; i++) {
        struct in_addr a;
        memcpy(&a, he->h_addr_list[i], sizeof a);
        JS_SetPropertyUint32(ctx, arr, i, JS_NewString(ctx, inet_ntoa(a)));
    }
    return arr;
}

/* tcpConnect(ip, port) -> fd. Blocking connect, then the socket is set non-blocking. */
static JSValue nx_tcpConnect(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    const char *ip = JS_ToCString(ctx, argv[0]);
    int32_t port;
    struct sockaddr_in sa;
    int fd, one = 1;
    if (!ip) return JS_EXCEPTION;
    if (JS_ToInt32(ctx, &port, argv[1])) { JS_FreeCString(ctx, ip); return JS_EXCEPTION; }
    memset(&sa, 0, sizeof sa);
    sa.sin_family = AF_INET;
    sa.sin_port = htons((unsigned short)port);
    sa.sin_addr.s_addr = inet_addr(ip);
    JS_FreeCString(ctx, ip);
    fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0) return throw_errno(ctx, "socket");
    if (connect(fd, (struct sockaddr *)&sa, sizeof sa) < 0) {
        int e = errno;
        close(fd);
        errno = e;
        return throw_errno(ctx, "connect");
    }
    setsockopt(fd, IPPROTO_TCP, TCP_NODELAY, (char *)&one, sizeof one);
    fcntl(fd, F_SETFL, fcntl(fd, F_GETFL, 0) | O_NONBLOCK);
    return JS_NewInt32(ctx, fd);
}

/* sockRead(fd, maxBytes) -> ArrayBuffer | null (EOF) | undefined (would block) */
static JSValue nx_sockRead(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    int32_t fd, max;
    uint8_t buf[16384];
    ssize_t n;
    if (JS_ToInt32(ctx, &fd, argv[0]) || JS_ToInt32(ctx, &max, argv[1]))
        return JS_EXCEPTION;
    if (max <= 0 || max > (int32_t)sizeof buf) max = sizeof buf;
    n = read(fd, buf, max);
    if (n < 0) {
        if (errno == EAGAIN || errno == EWOULDBLOCK || errno == EINTR) return JS_UNDEFINED;
        return throw_errno(ctx, "read");
    }
    if (n == 0) return JS_NULL;
    return JS_NewArrayBufferCopy(ctx, buf, n);
}

/* sockWrite(fd, bytes) -> number written (0 if it would block) */
static JSValue nx_sockWrite(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    int32_t fd;
    size_t len;
    uint8_t *p;
    ssize_t n;
    if (JS_ToInt32(ctx, &fd, argv[0])) return JS_EXCEPTION;
    p = get_bytes(ctx, argv[1], &len);
    if (!p) return JS_EXCEPTION;
    n = write(fd, p, len);
    if (n < 0) {
        if (errno == EAGAIN || errno == EWOULDBLOCK || errno == EINTR) return JS_NewInt32(ctx, 0);
        return throw_errno(ctx, "write");
    }
    return JS_NewInt64(ctx, n);
}


/* tcpListen(ip, port) -> [fd, boundPort]. Non-blocking listening socket. */
static JSValue nx_tcpListen(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    const char *ip = JS_ToCString(ctx, argv[0]);
    int32_t port;
    struct sockaddr_in sa;
    int fd, one = 1, alen = sizeof sa;
    JSValue arr;
    if (!ip) return JS_EXCEPTION;
    if (JS_ToInt32(ctx, &port, argv[1])) { JS_FreeCString(ctx, ip); return JS_EXCEPTION; }
    memset(&sa, 0, sizeof sa);
    sa.sin_family = AF_INET;
    sa.sin_port = htons((unsigned short)port);
    sa.sin_addr.s_addr = inet_addr(ip);
    JS_FreeCString(ctx, ip);
    fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0) return throw_errno(ctx, "socket");
    setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, (char *)&one, sizeof one);
    if (bind(fd, (struct sockaddr *)&sa, sizeof sa) < 0 || listen(fd, 16) < 0) {
        int e = errno; close(fd); errno = e;
        return throw_errno(ctx, "listen");
    }
    getsockname(fd, (struct sockaddr *)&sa, (void *)&alen);
    fcntl(fd, F_SETFL, fcntl(fd, F_GETFL, 0) | O_NONBLOCK);
    arr = JS_NewArray(ctx);
    JS_SetPropertyUint32(ctx, arr, 0, JS_NewInt32(ctx, fd));
    JS_SetPropertyUint32(ctx, arr, 1, JS_NewInt32(ctx, ntohs(sa.sin_port)));
    return arr;
}

/* accept(fd) -> client fd (non-blocking) or -1 */
static JSValue nx_accept(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    int32_t fd;
    int c;
    if (JS_ToInt32(ctx, &fd, argv[0])) return JS_EXCEPTION;
    c = accept(fd, NULL, NULL);
    if (c >= 0) fcntl(c, F_SETFL, fcntl(c, F_GETFL, 0) | O_NONBLOCK);
    return JS_NewInt32(ctx, c);
}

static JSValue nx_setNonBlock(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    int32_t fd;
    int on = JS_ToBool(ctx, argv[1]), fl;
    if (JS_ToInt32(ctx, &fd, argv[0])) return JS_EXCEPTION;
    fl = fcntl(fd, F_GETFL, 0);
    fcntl(fd, F_SETFL, on ? (fl | O_NONBLOCK) : (fl & ~O_NONBLOCK));
    return JS_UNDEFINED;
}

/* ---------------- TLS (BearSSL engine as a state machine) ---------------- */

typedef struct {
    br_ssl_client_context cc;
    br_x509_minimal_context xc;
    unsigned char iobuf[BR_SSL_BUFSIZE_BIDI];
} NXTls;

static JSClassID nx_tls_class_id;

static void nx_tls_finalizer(JSRuntime *rt, JSValue val)
{
    js_free_rt(rt, JS_GetOpaque(val, nx_tls_class_id));
}

/* tlsNew(serverName) */
static JSValue nx_tlsNew(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    const char *sn = JS_ToCString(ctx, argv[0]);
    NXTls *t;
    JSValue obj;
    unsigned char seed[32];
    if (!sn) return JS_EXCEPTION;
    t = js_mallocz(ctx, sizeof *t);
    if (!t) { JS_FreeCString(ctx, sn); return JS_EXCEPTION; }
    br_ssl_client_init_full(&t->cc, &t->xc, TAs, TAs_NUM);
    br_ssl_engine_set_buffer(&t->cc.eng, t->iobuf, sizeof t->iobuf, 1);
    random_fill(seed, sizeof seed);
    br_ssl_engine_inject_entropy(&t->cc.eng, seed, sizeof seed);
    if (!br_ssl_client_reset(&t->cc, sn, 0)) {
        JS_FreeCString(ctx, sn);
        js_free(ctx, t);
        return JS_ThrowTypeError(ctx, "TLS reset failed");
    }
    JS_FreeCString(ctx, sn);
    obj = JS_NewObjectClass(ctx, nx_tls_class_id);
    if (JS_IsException(obj)) { js_free(ctx, t); return obj; }
    JS_SetOpaque(obj, t);
    return obj;
}

/* tlsState(t) -> BR_SSL_* bit mask (CLOSED=1 SENDREC=2 RECVREC=4 SENDAPP=8 RECVAPP=16) */
static JSValue nx_tlsState(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    NXTls *t = JS_GetOpaque2(ctx, argv[0], nx_tls_class_id);
    if (!t) return JS_EXCEPTION;
    return JS_NewInt32(ctx, br_ssl_engine_current_state(&t->cc.eng));
}

static JSValue nx_tlsError(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    NXTls *t = JS_GetOpaque2(ctx, argv[0], nx_tls_class_id);
    if (!t) return JS_EXCEPTION;
    return JS_NewInt32(ctx, br_ssl_engine_last_error(&t->cc.eng));
}

/* tlsTakeRecords(t) -> ArrayBuffer of record bytes for the socket, or null */
static JSValue nx_tlsTakeRecords(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    NXTls *t = JS_GetOpaque2(ctx, argv[0], nx_tls_class_id);
    unsigned char *buf;
    size_t len;
    JSValue r;
    if (!t) return JS_EXCEPTION;
    buf = br_ssl_engine_sendrec_buf(&t->cc.eng, &len);
    if (!buf || !len) return JS_NULL;
    r = JS_NewArrayBufferCopy(ctx, buf, len);
    br_ssl_engine_sendrec_ack(&t->cc.eng, len);
    return r;
}

/* tlsPutRecords(t, bytes) -> number of bytes the engine accepted */
static JSValue nx_tlsPutRecords(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    NXTls *t = JS_GetOpaque2(ctx, argv[0], nx_tls_class_id);
    size_t len, done = 0;
    uint8_t *p;
    if (!t) return JS_EXCEPTION;
    p = get_bytes(ctx, argv[1], &len);
    if (!p) return JS_EXCEPTION;
    while (done < len) {
        size_t room;
        unsigned char *buf = br_ssl_engine_recvrec_buf(&t->cc.eng, &room);
        if (!buf || !room) break;
        if (room > len - done) room = len - done;
        memcpy(buf, p + done, room);
        br_ssl_engine_recvrec_ack(&t->cc.eng, room);
        done += room;
    }
    return JS_NewInt64(ctx, done);
}

/* tlsWriteApp(t, bytes) -> number accepted (flushes the record) */
static JSValue nx_tlsWriteApp(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    NXTls *t = JS_GetOpaque2(ctx, argv[0], nx_tls_class_id);
    size_t len, done = 0;
    uint8_t *p;
    if (!t) return JS_EXCEPTION;
    p = get_bytes(ctx, argv[1], &len);
    if (!p) return JS_EXCEPTION;
    while (done < len) {
        size_t room;
        unsigned char *buf = br_ssl_engine_sendapp_buf(&t->cc.eng, &room);
        if (!buf || !room) break;
        if (room > len - done) room = len - done;
        memcpy(buf, p + done, room);
        br_ssl_engine_sendapp_ack(&t->cc.eng, room);
        done += room;
    }
    br_ssl_engine_flush(&t->cc.eng, 0);
    return JS_NewInt64(ctx, done);
}

/* tlsReadApp(t) -> ArrayBuffer of decrypted bytes, or null */
static JSValue nx_tlsReadApp(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    NXTls *t = JS_GetOpaque2(ctx, argv[0], nx_tls_class_id);
    unsigned char *buf;
    size_t len;
    JSValue r;
    if (!t) return JS_EXCEPTION;
    buf = br_ssl_engine_recvapp_buf(&t->cc.eng, &len);
    if (!buf || !len) return JS_NULL;
    r = JS_NewArrayBufferCopy(ctx, buf, len);
    br_ssl_engine_recvapp_ack(&t->cc.eng, len);
    return r;
}

static JSValue nx_tlsClose(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    NXTls *t = JS_GetOpaque2(ctx, argv[0], nx_tls_class_id);
    if (!t) return JS_EXCEPTION;
    br_ssl_engine_close(&t->cc.eng);
    return JS_UNDEFINED;
}

/* ---------------- files and system ---------------- */

static JSValue nx_chmod(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    const char *p = JS_ToCString(ctx, argv[0]);
    int32_t mode;
    int r;
    if (!p) return JS_EXCEPTION;
    if (JS_ToInt32(ctx, &mode, argv[1])) { JS_FreeCString(ctx, p); return JS_EXCEPTION; }
    r = chmod(p, mode);
    JS_FreeCString(ctx, p);
    return JS_NewInt32(ctx, r < 0 ? -errno : 0);
}

static JSValue nx_fsync(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    int32_t fd;
    if (JS_ToInt32(ctx, &fd, argv[0])) return JS_EXCEPTION;
    return JS_NewInt32(ctx, fsync(fd) < 0 ? -errno : 0);
}

static JSValue nx_ftruncate(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    int32_t fd;
    int64_t len;
    if (JS_ToInt32(ctx, &fd, argv[0]) || JS_ToInt64(ctx, &len, argv[1])) return JS_EXCEPTION;
    return JS_NewInt32(ctx, ftruncate(fd, (off_t)len) < 0 ? -errno : 0);
}

static JSValue nx_access(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    const char *p = JS_ToCString(ctx, argv[0]);
    int32_t mode;
    int r;
    if (!p) return JS_EXCEPTION;
    if (JS_ToInt32(ctx, &mode, argv[1])) { JS_FreeCString(ctx, p); return JS_EXCEPTION; }
    r = access(p, mode);
    JS_FreeCString(ctx, p);
    return JS_NewInt32(ctx, r < 0 ? -errno : 0);
}

static JSValue nx_userInfo(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    JSValue o = JS_NewObject(ctx);
    struct passwd *pw = getpwuid(getuid());
    JS_SetPropertyStr(ctx, o, "uid", JS_NewInt32(ctx, getuid()));
    JS_SetPropertyStr(ctx, o, "gid", JS_NewInt32(ctx, getgid()));
    JS_SetPropertyStr(ctx, o, "username", JS_NewString(ctx, pw ? pw->pw_name : "user"));
    JS_SetPropertyStr(ctx, o, "homedir", JS_NewString(ctx, pw ? pw->pw_dir : "/"));
    JS_SetPropertyStr(ctx, o, "shell", JS_NewString(ctx, pw && pw->pw_shell ? pw->pw_shell : "/bin/sh"));
    return o;
}

static JSValue nx_uname(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    JSValue o = JS_NewObject(ctx);
    char host[256];
#ifdef __NeXT__
    JS_SetPropertyStr(ctx, o, "sysname", JS_NewString(ctx, "OPENSTEP"));
    JS_SetPropertyStr(ctx, o, "release", JS_NewString(ctx, "4.2"));
    JS_SetPropertyStr(ctx, o, "machine", JS_NewString(ctx, "i386"));
#else
    struct utsname u;
    uname(&u);
    JS_SetPropertyStr(ctx, o, "sysname", JS_NewString(ctx, u.sysname));
    JS_SetPropertyStr(ctx, o, "release", JS_NewString(ctx, u.release));
    JS_SetPropertyStr(ctx, o, "machine", JS_NewString(ctx, u.machine));
#endif
    if (gethostname(host, sizeof host) < 0) strcpy(host, "localhost");
    host[sizeof host - 1] = 0;
    JS_SetPropertyStr(ctx, o, "nodename", JS_NewString(ctx, host));
    return o;
}

static JSValue nx_umask(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    int32_t m;
    int old;
    if (argc < 1 || JS_IsUndefined(argv[0])) {
        old = umask(022);
        umask(old);
        return JS_NewInt32(ctx, old);
    }
    if (JS_ToInt32(ctx, &m, argv[0])) return JS_EXCEPTION;
    return JS_NewInt32(ctx, umask(m));
}

static JSValue nx_getppid(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv)
{
    return JS_NewInt32(ctx, getppid());
}

static const JSCFunctionListEntry nx_funcs[] = {
    JS_CFUNC_DEF("randomBytes", 1, nx_randomBytes),
    JS_CFUNC_DEF("hashNew", 2, nx_hashNew),
    JS_CFUNC_DEF("hashUpdate", 2, nx_hashUpdate),
    JS_CFUNC_DEF("hashDigest", 1, nx_hashDigest),
    JS_CFUNC_DEF("resolve", 1, nx_resolve),
    JS_CFUNC_DEF("tcpConnect", 2, nx_tcpConnect),
    JS_CFUNC_DEF("sockRead", 2, nx_sockRead),
    JS_CFUNC_DEF("sockWrite", 2, nx_sockWrite),
    JS_CFUNC_DEF("setNonBlock", 2, nx_setNonBlock),
    JS_CFUNC_DEF("tcpListen", 2, nx_tcpListen),
    JS_CFUNC_DEF("accept", 1, nx_accept),
    JS_CFUNC_DEF("tlsNew", 1, nx_tlsNew),
    JS_CFUNC_DEF("tlsState", 1, nx_tlsState),
    JS_CFUNC_DEF("tlsError", 1, nx_tlsError),
    JS_CFUNC_DEF("tlsTakeRecords", 1, nx_tlsTakeRecords),
    JS_CFUNC_DEF("tlsPutRecords", 2, nx_tlsPutRecords),
    JS_CFUNC_DEF("tlsWriteApp", 2, nx_tlsWriteApp),
    JS_CFUNC_DEF("tlsReadApp", 1, nx_tlsReadApp),
    JS_CFUNC_DEF("tlsClose", 1, nx_tlsClose),
    JS_CFUNC_DEF("chmod", 2, nx_chmod),
    JS_CFUNC_DEF("fsync", 1, nx_fsync),
    JS_CFUNC_DEF("ftruncate", 2, nx_ftruncate),
    JS_CFUNC_DEF("access", 2, nx_access),
    JS_CFUNC_DEF("userInfo", 0, nx_userInfo),
    JS_CFUNC_DEF("uname", 0, nx_uname),
    JS_CFUNC_DEF("umask", 1, nx_umask),
    JS_CFUNC_DEF("getppid", 0, nx_getppid),
};

static int nx_init(JSContext *ctx, JSModuleDef *m)
{
    JSClassDef hc = { "NXHash", .finalizer = nx_hash_finalizer };
    JSClassDef tc = { "NXTls", .finalizer = nx_tls_finalizer };
    JSRuntime *rt = JS_GetRuntime(ctx);
    JS_NewClassID(rt, &nx_hash_class_id);
    JS_NewClass(rt, nx_hash_class_id, &hc);
    JS_NewClassID(rt, &nx_tls_class_id);
    JS_NewClass(rt, nx_tls_class_id, &tc);
    return JS_SetModuleExportList(ctx, m, nx_funcs, countof(nx_funcs));
}

JSModuleDef *js_init_module_nx(JSContext *ctx, const char *name)
{
    JSModuleDef *m = JS_NewCModule(ctx, name, nx_init);
    if (!m) return NULL;
    JS_AddModuleExportList(ctx, m, nx_funcs, countof(nx_funcs));
    return m;
}
