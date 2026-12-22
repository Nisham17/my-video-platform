
export async function onRequestPost({ request, env }) {
  try {
    const auth = request.headers.get("Authorization");

    if (
      !env.ADMIN_UPLOAD_TOKEN ||
      auth !== `Bearer ${env.ADMIN_UPLOAD_TOKEN}`
    ) {
      return Response.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const form = await request.formData();
    const file = form.get("video");
    const title = form.get("title");
    const description = form.get("description") || "";

    if (!file || typeof file === "string" || !title) {
      return Response.json(
        { success: false, error: "Video and title required" },
        { status: 400 }
      );
    }

    const allowed = [
      "video/mp4",
      "video/webm",
      "video/quicktime"
    ];

    if (!allowed.includes(file.type)) {
      return Response.json(
        { success: false, error: "Unsupported video format" },
        { status: 400 }
      );
    }

    if (file.size > 100 * 1024 * 1024) {
      return Response.json(
        { success: false, error: "Maximum upload size is 100MB" },
        { status: 413 }
      );
    }

    const id = crypto.randomUUID();
    const key = `videos/${id}`;

    await env.VIDEOS_BUCKET.put(key, file.stream(), {
      httpMetadata: {
        contentType: file.type
      }
    });

    await env.DB.prepare(`
      INSERT INTO videos
      (title, description, r2_key, status)
      VALUES (?, ?, ?, 'published')
    `).bind(title, description, key).run();

    return Response.json({
      success: true,
      message: "Video uploaded successfully",
      video: {
        id,
        title,
        status: "published"
      }
    });

  } catch (error) {
    return Response.json(
      { success: false, error: "Upload failed" },
      { status: 500 }
    );
  }
}
