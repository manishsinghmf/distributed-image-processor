import { Router } from "express";
import { getImageJobResult } from "../controllers/image.controller.js";

const router = Router();

router.get("/:id/result", getImageJobResult);

export default router;
