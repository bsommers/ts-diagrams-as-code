/** Python exception classes the port raises, so callers and tests can tell them apart. */
export class ValueError extends Error {
  override name = "ValueError";
}
/** Python `TypeError`. Also a JavaScript `TypeError`, so `instanceof TypeError` works. */
export class TypeError_ extends TypeError {
  override name = "TypeError";
}
export class KeyError extends Error {
  override name = "KeyError";
}
