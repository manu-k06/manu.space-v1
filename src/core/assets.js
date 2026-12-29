// Start requests together but let the browser decode the most visible
// images first. A failed pre-decode must never block a scene change.
export async function decodeImages(images, signal) {
  for (const image of images) {
    if (signal.aborted) return;
    try {
      await image.decode();
    } catch {
      // The image element retains its ordinary load/error behaviour.
    }
  }
}
