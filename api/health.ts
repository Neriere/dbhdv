import type { Request, Response } from "express";

export default function handler(_req: Request, res: Response) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.status(200).json({ status: "ok", message: "pong", service: "DofusDB API Proxy & Explorer Server", time: Date.now() });
}
