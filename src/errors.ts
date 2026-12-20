/** Python exception classes the port raises, so callers and tests can tell them apart. */
export class ValueError extends Error {
  override name = "ValueError";
}
export class TypeError_ extends Error {
  override name = "TypeError";
}
export class KeyError extends Error {
  override name = "KeyError";
}
