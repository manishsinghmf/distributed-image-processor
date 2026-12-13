
export interface ImageProcessingMessage {
  jobId: string;
  originalRustfsKey: string;
  mimeType: string;
  operations: {
    resize?: {
      width: number;
      height: number;
    };
    grayscale?: boolean;
  };
}
