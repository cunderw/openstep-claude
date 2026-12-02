/* nxnode: QuickJS host for the Node compatibility layer.
 *
 *   nxnode SCRIPT.js|SCRIPT.qbc [args...]   run an ES module (source or bytecode)
 *   nxnode --compile IN.js OUT.qbc          compile an ES module to bytecode
 *
 * Modules available to scripts: "qjs:std", "qjs:os" (quickjs-libc) and "nx" (nx.c).
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "quickjs.h"
#include "quickjs-libc.h"

JSModuleDef *js_init_module_nx(JSContext *ctx, const char *name);

static JSContext *new_context(JSRuntime *rt)
{
    JSContext *ctx = JS_NewContext(rt);
    if (!ctx)
        return NULL;
    js_init_module_std(ctx, "qjs:std");
    js_init_module_os(ctx, "qjs:os");
    js_init_module_nx(ctx, "nx");
    return ctx;
}

static void rejection_tracker(JSContext *ctx, JSValueConst promise, JSValueConst reason,
                              bool is_handled, void *opaque)
{
    const char *s;
    JSValue global, hook;
    /* The shim (process.js) defines __nxOnRejection. It reports a rejection that is still
       unhandled at the end of the current task, as Node does. */
    global = JS_GetGlobalObject(ctx);
    hook = JS_GetPropertyStr(ctx, global, "__nxOnRejection");
    JS_FreeValue(ctx, global);
    if (JS_IsFunction(ctx, hook)) {
        JSValue argv[3], ret;
        argv[0] = (JSValue)promise;
        argv[1] = (JSValue)reason;
        argv[2] = JS_NewBool(ctx, is_handled);
        ret = JS_Call(ctx, hook, JS_UNDEFINED, 3, argv);
        if (JS_IsException(ret))
            JS_FreeValue(ctx, JS_GetException(ctx));
        JS_FreeValue(ctx, ret);
    }
    JS_FreeValue(ctx, hook);
    if (is_handled)
        return;
    s = JS_ToCString(ctx, reason);
    if (getenv("NXNODE_DEBUG_REJECTIONS")) {
        JSValue st = JS_GetPropertyStr(ctx, reason, "stack");
        const char *ss = JS_ToCString(ctx, st);
        fprintf(stderr, "nxnode: unhandled rejection: %s\n%s\n", s ? s : "?", ss ? ss : "");
        JS_FreeCString(ctx, ss);
        JS_FreeValue(ctx, st);
    }
    JS_FreeCString(ctx, s);
}

static int compile(JSContext *ctx, const char *in, const char *out)
{
    size_t len, blen;
    uint8_t *buf = js_load_file(ctx, &len, in), *bc;
    JSValue fn;
    FILE *f;
    if (!buf) { perror(in); return 1; }
    {
        /* Record an absolute module name so that import.meta.url works from any directory. */
        char abs[1024];
        const char *name = realpath(in, abs) ? abs : in;
        fn = JS_Eval(ctx, (char *)buf, len, name, JS_EVAL_TYPE_MODULE | JS_EVAL_FLAG_COMPILE_ONLY);
    }
    js_free(ctx, buf);
    if (JS_IsException(fn)) { js_std_dump_error(ctx); return 1; }
    bc = JS_WriteObject(ctx, &blen, fn, JS_WRITE_OBJ_BYTECODE | JS_WRITE_OBJ_STRIP_SOURCE);
    JS_FreeValue(ctx, fn);
    if (!bc) { js_std_dump_error(ctx); return 1; }
    f = fopen(out, "wb");
    if (!f || fwrite(bc, 1, blen, f) != blen) { perror(out); return 1; }
    fclose(f);
    js_free(ctx, bc);
    return 0;
}

static int run(JSContext *ctx, const char *path)
{
    size_t len;
    uint8_t *buf = js_load_file(ctx, &len, path);
    JSValue val;
    if (!buf) { perror(path); return 1; }
    if (len > 4 && !strcmp(path + strlen(path) - 4, ".qbc")) {
        val = JS_ReadObject(ctx, buf, len, JS_READ_OBJ_BYTECODE);
        js_free(ctx, buf);
        if (JS_IsException(val)) { js_std_dump_error(ctx); return 1; }
        if (JS_ResolveModule(ctx, val) < 0) { js_std_dump_error(ctx); return 1; }
        if (js_module_set_import_meta(ctx, val, false, true) < 0) { js_std_dump_error(ctx); return 1; }
    } else {
        val = JS_Eval(ctx, (char *)buf, len, path, JS_EVAL_TYPE_MODULE | JS_EVAL_FLAG_COMPILE_ONLY);
        js_free(ctx, buf);
        if (JS_IsException(val)) { js_std_dump_error(ctx); return 1; }
        if (js_module_set_import_meta(ctx, val, true, true) < 0) { js_std_dump_error(ctx); return 1; }
    }
    val = JS_EvalFunction(ctx, val);
    val = js_std_await(ctx, val);
    if (JS_IsException(val)) { js_std_dump_error(ctx); return 1; }
    JS_FreeValue(ctx, val);
    return 0;
}

int main(int argc, char **argv)
{
    JSRuntime *rt;
    JSContext *ctx;
    int r;
    if (argc < 2) {
        fprintf(stderr, "usage: nxnode SCRIPT [args] | nxnode --compile IN.js OUT.qbc\n");
        return 2;
    }
    rt = JS_NewRuntime();
    JS_SetMaxStackSize(rt, 64 * 1024 * 1024);
    js_std_set_worker_new_context_func(new_context);
    js_std_init_handlers(rt);
    JS_SetModuleLoaderFunc2(rt, NULL, js_module_loader, js_module_check_attributes, NULL);
    JS_SetHostPromiseRejectionTracker(rt, rejection_tracker, NULL);
    ctx = new_context(rt);
    if (!strcmp(argv[1], "--compile")) {
        if (argc != 4) return 2;
        return compile(ctx, argv[2], argv[3]);
    }
    js_std_add_helpers(ctx, argc - 1, argv + 1);
    r = run(ctx, argv[1]);
    if (r == 0) {
        r = js_std_loop(ctx);
        if (r) js_std_dump_error(ctx);
    }
    js_std_free_handlers(rt);
    JS_FreeContext(ctx);
    JS_FreeRuntime(rt);
    return r;
}
