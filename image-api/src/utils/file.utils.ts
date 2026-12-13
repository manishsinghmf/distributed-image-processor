
import { unlink } from "node:fs/promises";

export async function removeTempFile(filePath: string): Promise<void> {
  try {
    await unlink(filePath);
  } catch (error) {
    const fileError = error as NodeJS.ErrnoException;

    // The file may already have been removed.
    if (fileError.code === "ENOENT") {
      return;
    }

    console.error("Failed to remove temporary file:", fileError);
  }
}
