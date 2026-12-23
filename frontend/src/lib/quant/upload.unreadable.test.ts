import { fileToBase64 } from "./upload";

it("says the file must be chosen again when the browser can no longer read it", async () => {
  // What a browser does when the chosen file was edited, moved or deleted on disk.
  const file = {
    arrayBuffer: () => Promise.reject(new DOMException("changed on disk", "NotReadableError")),
  } as unknown as Blob;
  await expect(fileToBase64(file)).rejects.toThrow(/Could not read the file.*choose it again/);
});
