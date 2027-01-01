# Quote Lab · local MCP tools

Use Node.js 24 to run a local, read-only demonstration against the same [review and search logic](../core.js) as the quote exercise. The server takes already extracted text. Use the [sample quote](../ocr/sample.txt) or the [local OCR adapter](../ocr/README.md) before calling it. No npm install or API key is needed.

## Reproduce the checks

From the repository root, run the following command.

```sh
node --test quote-lab/mcp/server.test.js
```

The last test starts the actual server as a child process, completes initialization, discovers tools and checks both deadline choices and a cited procedure. It uses a local protocol fixture. Compatibility with individual desktop apps still needs testing.

## Connect a client

For a client using a JSON `mcpServers` configuration, replace the example path with the absolute path to your checkout. Merge just the new entry into the existing settings. If Node is missing from the client's PATH, use the absolute path to the Node.js executable as `command`.

```json
{
  "mcpServers": {
    "hovlem-quote-lab": {
      "command": "node",
      "args": ["C:/projects/hovlem-agent-os/quote-lab/mcp/server.js"]
    }
  }
}
```

On another operating system, use the equivalent local path. Starting the command by itself waits for protocol messages on standard input. It does not open a web page.

### 先用模擬資料試兩個問題

1. 呼叫 `search_sop`，詢問「LT-12 燈數」，版次選 B。核對引用的 SPEC-B，確認依據屬於目標版次。
2. 把範例報價文字交給 `quote_review`，先設定 45 天到倉，再改成 50 天。比較 HOLD 和 REVIEW 的原因。REVIEW 仍需人工確認，工具不會寄信或下單。

Pass the following argument objects to each tool. Do not submit client records or real supplier prices.

**search_sop**

```json
{"question":"LT-12 燈數","revision":"B"}
```

**quote_review**

```json
{
  "text": "SUPPLIER QUOTE\nQuote: Q-1042\nSKU: LT-12\nRevision: B\nLEDs: 2\nQuantity: 1200\nUnit: USD 5.40\nTotal: USD 6480.00\nTerms: FOB Yantian\nLead: 35 days",
  "warehouseDays": 45
}
```

## Protocol and boundaries

- The server implements the [2025-11-25 lifecycle](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle), [stdio transport](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports), ping and a fixed [tool list](https://modelcontextprotocol.io/specification/2025-11-25/server/tools). It offers only that version during negotiation. A client unable to use this version should disconnect. Send `notifications/initialized` after the handshake.
- Supply one UTF-8 JSON-RPC object per line, up to 65,536 bytes before the newline. Use unique string or safe integer request IDs. Close stdin to stop. Calls run sequentially. Tool schemas use the default JSON Schema 2020-12 dialect.
- Both arguments of each tool are required. Quote text is limited to 8,192 UTF-16 code units and questions to 300. Use an integer warehouse deadline of 1–365 days and revision A or B. Unexpected argument names and blank text are rejected.
- Results include a JSON text block and the matching `structuredContent`. HOLD and NO_EVIDENCE are business outcomes. Invalid tool arguments return `isError: true`. Malformed messages, unknown tools and unavailable methods return protocol errors.
- The server exposes no file, shell, messaging, resource, payment or approval tools. It has no HTTP listener, remote authentication, model calls or persistent history. An attached client may independently transmit inputs or outputs. Keep the exercise fictional, inspect citations and review every decision.
