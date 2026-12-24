import { Router } from "express";
import suiteScriptHandler from "../../../api/market/suite-script.js";
import downloadBatHandler from "../../../api/market/download-bat.js";

const router = Router();

router.get("/market/suite-script", (req, res) => {
  return suiteScriptHandler(req, res);
});

router.get("/market/download-py", (req, res) => {
  res.redirect("/api/market/suite-script");
});

router.get("/market/download-bat", (req, res) => {
  return downloadBatHandler(req, res);
});

export default router;
