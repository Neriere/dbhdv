import { Router } from "express";
import tokensHandler from "../../../api/tokens.js";

const router = Router();

router.all("/tokens", (req, res) => {
  return tokensHandler(req, res);
});

export default router;
