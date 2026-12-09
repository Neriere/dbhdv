import { Router } from "express";

const router = Router();

const FALLBACK_SERVERS = [
  { _id: "draconiros", name: "Draconiros" },
  { _id: "kourial", name: "Kourial" },
  { _id: "mikhal", name: "Mikhal" },
  { _id: "dakal", name: "Dakal" },
  { _id: "brial", name: "Brial" },
  { _id: "rafal", name: "Rafal" },
  { _id: "salar", name: "Salar" },
  { _id: "talkasha", name: "TalKasha" },
  { _id: "hellmina", name: "HellMina" },
  { _id: "imagiro", name: "Imagiro" },
  { _id: "orukam", name: "Orukam" },
  { _id: "tylezia", name: "Tylezia" },
  { _id: "ombre", name: "Ombre" },
];

const DEPRECATED_RESPONSE = {
  success: false,
  code: "DOFOCUS_API_DEPRECATED",
  mode: "manual",
  error:
    "La sincronización automática vía API de DoFocus fue retirada por cambios de política de DoFocus. Importa los coeficientes manualmente desde la extensión o archivo JSON.",
};

router.get("/dofocus/servers", (_req, res) => {
  res.json(FALLBACK_SERVERS);
});

router.get("/dofocus/sync-all-status", (_req, res) => {
  res.json({
    isSyncRunning: false,
    disabled: true,
    mode: "manual",
    lastSyncTimestamp: null,
    nextSyncTimestamp: null,
    serverStatuses: {},
  });
});

router.post("/dofocus/sync-all", (_req, res) => {
  res.status(410).json(DEPRECATED_RESPONSE);
});

router.post("/dofocus/sync-server", (_req, res) => {
  res.status(410).json(DEPRECATED_RESPONSE);
});

router.get("/dofocus/coefficients/:serverName", (_req, res) => {
  res.status(410).json(DEPRECATED_RESPONSE);
});

router.get("/dofocus/item/:id", (_req, res) => {
  res.status(410).json(DEPRECATED_RESPONSE);
});

export default router;
