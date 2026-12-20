// Barkod okuyucu: tarayıcıda yerleşik okuyucu varsa onu, yoksa (ör. iPhone) ZXing'i kullanır.
import { BarcodeFormat, BinaryBitmap, DecodeHintType, HTMLCanvasElementLuminanceSource, HybridBinarizer, MultiFormatReader } from "@zxing/library";

export async function createReader() {
  const native = await window.BarcodeDetector?.getSupportedFormats().catch(() => []);
  if (native?.includes("ean_13")) {
    const detector = new BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a"] });
    return async (canvas) => (await detector.detect(canvas))[0]?.rawValue ?? null;
  }
  const reader = new MultiFormatReader();
  reader.setHints(new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A]], [DecodeHintType.TRY_HARDER, true]]));
  return async (canvas) => {
    try {
      return reader.decodeWithState(new BinaryBitmap(new HybridBinarizer(new HTMLCanvasElementLuminanceSource(canvas)))).getText();
    } catch {
      return null; // bu karede barkod yok
    }
  };
}
