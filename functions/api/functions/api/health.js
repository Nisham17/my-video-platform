
export async function onRequest(context) {
  try {
    const result = await context.env.DB
      .prepare("SELECT 1 AS connected")
      .first();

    return Response.json({
      success: true,
      message: "Nisham Video Platform API is working",
      database: result.connected === 1 ? "Connected" : "Error"
    });

  } catch (error) {
    return Response.json({
      success: false,
      database: "Connection failed",
      error: error.message
    }, { status: 500 });
  }
}
