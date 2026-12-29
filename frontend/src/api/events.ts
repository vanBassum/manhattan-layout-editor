/** The events of an answer of the backend, as they come. */
export async function* eventsOf<TEvent>(
  stream: ReadableStream<Uint8Array<ArrayBuffer>>
): AsyncGenerator<TEvent> {
  const reader = stream.pipeThrough(new TextDecoderStream()).getReader()
  let rest = ""
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return
    // An event ends with an empty line, and can come in more than one piece.
    const events = (rest + value).split("\n\n")
    rest = events.pop()!
    for (const event of events) {
      const data = event.split("\n").find((line) => line.startsWith("data: "))
      if (data) yield JSON.parse(data.slice("data: ".length)) as TEvent
    }
  }
}
