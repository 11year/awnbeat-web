// Match AuthenticatedMedia in the app. Never send session headers to a URL
// taken from user content. Supabase authorizes each object on its own project.
export async function mediaUrl(client, src) {
  if (!src || !client || !/^https:\/\//i.test(src)) return src;
  try {
    const url = new URL(src);
    if (url.origin !== new URL(client.supabaseUrl).origin) return src;
    const match =
      /^\/storage\/v1\/object\/(?:public|authenticated|sign)\/(posts|communities|community-images|chat-media)\/(.+)$/.exec(
        url.pathname,
      );
    if (!match) return src;
    const path = decodeURIComponent(match[2]);
    if (path.split("/").some((p) => p === ".." || p === "." || !p)) return null;
    const { data, error } = await client.storage.from(match[1]).createSignedUrl(path, 3600);
    return error ? null : data.signedUrl;
  } catch {
    return null;
  }
}
export async function withMedia(client, post) {
  for (const field of ["image_urls", "video_urls"]) {
    if (!post[field]?.length) continue;
    const urls = await Promise.all(post[field].map((src) => mediaUrl(client, src)));
    post[field] = urls.filter(Boolean);
  }
}
// Re-encode to the app's JPEG format and omit embedded metadata.
export async function uploadPhoto(client, owner, file, bucket, folder) {
  if (!file || !file.size) return null;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024)
    throw Error("Choose a JPEG, PNG or WebP image up to 10 MB.");
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, (bucket === "profiles" ? 800 : 1600) / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.87));
  if (!blob) throw Error("The photo could not be prepared.");
  const storage = client.storage.from(bucket);
  const path = "users/" + owner + "/" + folder + "/" + crypto.randomUUID() + ".jpg";
  const { error } = await storage.upload(path, blob, { contentType: "image/jpeg" });
  if (error) throw error;
  const { data } = storage.getPublicUrl(path);
  return bucket === "posts"
    ? data.publicUrl.replace("/object/public/", "/object/authenticated/")
    : data.publicUrl;
}
