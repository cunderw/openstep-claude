# rstserver.py PORT N: reset the first N connections after the first read, then answer HTTP 200.
import socket, struct, sys
port, n = int(sys.argv[1]), int(sys.argv[2])
s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); s.bind(("127.0.0.1", port)); s.listen(8)
i = 0
while True:
    c, _ = s.accept(); c.recv(4096); i += 1
    if i <= n:
        c.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack("ii", 1, 0)); c.close(); print("reset", i, flush=True)
    else:
        c.sendall(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok"); c.close(); print("ok", i, flush=True)
