import { Server as SocketServer } from "socket.io";
import type { Server as HttpServer } from "http";

let io: SocketServer | null = null;

export function initSocket(server: HttpServer) {
  io = new SocketServer(server, {
    cors: {
      origin: true,
      credentials: true,
    },
    path: "/ws/socket.io",
  });

  io.on("connection", (socket) => {
    socket.on("join:order", (orderId: string) => {
      socket.join(`order:${orderId}`);
    });

    socket.on("leave:order", (orderId: string) => {
      socket.leave(`order:${orderId}`);
    });
  });

  return io;
}

export function getIO() {
  return io;
}

export function emitToOrder(orderId: string, event: string, data: unknown) {
  if (io) {
    io.to(`order:${orderId}`).emit(event, data);
  }
}
