export function uppercaseJob(text: string | undefined) {
  if (!text?.trim()) throw new Error("Expected nonblank text");
  return { name: "uppercase", data: { text } };
}

export function connectionOptions(address = process.env.REDIS_URL ?? "redis://127.0.0.1:6379") {
  const url = new URL(address);
  if (!["redis:", "rediss:"].includes(url.protocol) || !/^\/(\d+)?$|^$/.test(url.pathname)) {
    throw new Error("Expected a Redis URL with an optional database number");
  }
  return {
    host: url.hostname.replace(/^\[|\]$/g, ""),
    port: Number(url.port || 6379),
    db: Number(url.pathname.slice(1) || 0),
    username: decodeURIComponent(url.username) || undefined,
    password: decodeURIComponent(url.password) || undefined,
    tls: url.protocol === "rediss:" ? {} : undefined
  };
}
