
export async function onRequestPost({ request, env }) {
  try {
    // Check Cloudflare bindings
    if (!env.ADMIN_UPLOAD_TOKEN) {
      throw new Error("ADMIN_UPLOAD_TOKEN is not configured");
    }

    if (!env.VIDEOS_BUCKET) {
      throw new Error("VIDEOS_BUCKET R2 binding is missing");
    }

    if (!env.DB) {
      throw new Error("DB D1 binding is missing");
    }

    // Check admin authorization
    const auth = request.headers.get("Authorization");

    if (auth !== `Bearer ${env.ADMIN_UPLOAD_TOKEN}`) {
      return Response.json(
        { success: false, error: "Unauthorized: Invalid admin token" },
        { status: 401 }
      );
    }

    // Read form data
    const form = await request.formData();

    const file = form.get("video");
    const title = form.get("title");
    const description = form.get("description") || "";

    if (!file || typeof file === "string") {
      return Response.json(
        { success: false, error: "Please select a video file" },
        { status: 400 }
      );
    }

    if (!title || !String(title).trim()) {
      return Response.json(
        { success: false, error: "Video title is required" },
        { status: 400 }
      );
    }

    // Allowed video formats
    const allowedTypes = [
      "video/mp4",
      "video/webm",
      "video/quicktime"
    ];

    if (!allowedTypes.includes(file.type)) {
      return Response.json(
        {
          success: false,
          error: "Unsupported video format: " + (file.type || "unknown")
        },
        { status: 400 }
      );
    }

    // Maximum file size: 100 MB
    if (file.size > 100 * 1024 * 1024) {
      return Response.json(
        { success: false, error: "Maximum upload size is 100MB" },
        { status: 413 }
      );
    }

    if (file.size === 0) {
      return Response.json(
        { success: false, error: "Video file is empty" },
        { status: 400 }
      );
    }

    // Generate unique video ID
    const id = crypto.randomUUID();
    const key = `videos/${id}`;

    // Upload video to Cloudflare R2
    await env.VIDEOS_BUCKET.put(key, file.stream(), {
      httpMetadata: {
        contentType: file.type
      },
      customMetadata: {
        title: String(title).trim()
      }
    });

    // Save video information in D1
    await env.DB.prepare(`
      INSERT INTO videos
      (title, description, r2_key, status)
      VALUES (?, ?, ?, 'published')
    `)
      .bind(
        String(title).trim(),
        String(description),
        key
      )
      .run();

    return Response.json({
      success: true,
      message: "Video uploaded successfully",
      video: {
        id,
        title: String(title).trim(),
        description: String(description),
        r2_key: key,
        status: "published"
      }
    });

  } catch (error) {
    console.error("VIDEO UPLOAD ERROR:", error);

    return Response.json(
      {
        success: false,
        error: error.message || "Unknown upload error"
      },
      { status: 500 }
    );
  }
}
