// Resizes a photo in the browser before upload (gallery): a large version (max 2000 px)
// and a thumbnail (max 480 px), both JPEG. Re-encoding also drops EXIF metadata such as
// the GPS location, and a phone photo of 5–10 MB becomes a few hundred KB.
(function () {
  async function decode(file) {
    if (window.createImageBitmap) {
      try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { /* fall back */ }
    }
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("decode")); };
      img.src = url;
    });
  }

  function toJpeg(source, maxSide, quality) {
    const w = source.width, h = source.height;
    const scale = Math.min(1, maxSide / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; // transparent PNGs get a white background
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (!blob) return reject(new Error("encode"));
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(",")[1]);
        r.onerror = () => reject(new Error("encode"));
        r.readAsDataURL(blob);
      }, "image/jpeg", quality);
    });
  }

  // → { full: base64, thumb: base64 }; throws if the browser cannot read the file
  window.resizePhoto = async function (file) {
    const img = await decode(file);
    const full = await toJpeg(img, 2000, 0.85);
    const thumb = await toJpeg(img, 480, 0.8);
    if (img.close) img.close();
    return { full, thumb };
  };

  const readBase64 = (file) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1]);
    r.onerror = () => reject(new Error("Dosya okunamadı."));
    r.readAsDataURL(file);
  });

  // Cover images (activities, content): → { name, data } for /api/upload.
  // Photos are shrunk to max 2000 px JPEG, so large phone photos upload fine;
  // GIFs are kept as they are (animation).
  window.prepareUpload = async function (file) {
    const base = file.name.replace(/\.[^.]*$/, "") || "gorsel";
    if (/\.gif$/i.test(file.name) || file.type === "image/gif") {
      if (file.size > 6 * 1024 * 1024) throw new Error("GIF dosyası 6 MB'tan büyük.");
      return { name: file.name, data: await readBase64(file) };
    }
    try {
      const img = await decode(file);
      const data = await toJpeg(img, 2000, 0.88);
      if (img.close) img.close();
      return { name: base + ".jpg", data };
    } catch {
      throw new Error(/\.(heic|heif)$/i.test(file.name)
        ? "HEIC fotoğraflar bu tarayıcıda açılamıyor. Telefonda JPEG olarak kaydedip tekrar deneyin."
        : "Bu dosya bir fotoğraf olarak okunamadı (JPG, PNG, WEBP veya GIF seçin).");
    }
  };
})();
