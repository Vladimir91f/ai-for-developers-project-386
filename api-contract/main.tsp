import "@typespec/http";

using Http;

/** API календаря встреч: проверка доступности сервиса и работа с бронированиями. */
@service(#{ title: "AI for Developers API" })
namespace ApiContract;

/** Ответ эндпоинта проверки доступности. */
model PingResponse {
  /** Всегда "pong". */
  message: string;

  /** Время ответа сервера в формате ISO 8601. */
  timestamp: utcDateTime;
}

@tag("Health")
interface Health {
  /** Проверка доступности API. Возвращает pong, если сервис работает. */
  @route("/ping")
  @get
  ping(): PingResponse;
}
