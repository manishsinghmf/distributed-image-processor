
import { Router } from "express";
import {
  uploadImage,
  getImageJob,
} from "../controllers/image.controller.js";
import { upload } from "../middlewares/upload.js";

const router = Router();

router.post("/", upload.single("image"), uploadImage);

router.get("/:id", getImageJob);

export default router;
