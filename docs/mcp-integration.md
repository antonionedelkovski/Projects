# MCP (Model Context Protocol) Integration

## What is MCP?

The **Model Context Protocol (MCP)** is an open standard that allows AI models and agents to interact with external tools through a structured server interface. The `@playwright/mcp` package is the official Playwright MCP server -- it exposes browser automation capabilities (navigate, click, fill, screenshot, etc.) as MCP tools that any compatible AI agent can call.

In the context of this E2E project, MCP serves two purposes:

1. **AI-assisted test authoring** -- connect Claude Desktop (or another MCP client) to the MCP server so the AI can browse the application, inspect the DOM, and help you write or debug Page Object Model (POM) tests interactively.
2. **AI-in-the-loop test execution** -- run the MCP server alongside Playwright tests so that an AI agent can observe or drive browser actions during test runs.

---

## Prerequisites

```bash
npm install -D @playwright/mcp
```

The package is already listed in `devDependencies`. After cloning the repo, run `npm install` to ensure it is present.

---

## Starting the MCP Server

### Standalone (for AI tool connection)

```bash
npm run mcp:server
```

This starts the Playwright MCP server on port **3100** using the default chromium browser in headless mode. The server accepts connections via the SSE (Server-Sent Events) transport at:

```
http://localhost:3100
```

You can also start the server manually with custom options:

```bash
npx @playwright/mcp@latest --browser chromium --port 3100 --headless --viewport-size 1280x720
```

### Alongside tests

```bash
npm run mcp:test
```

This sets `MCP_ENABLED=true` and runs the full Playwright test suite. Tests that use the MCP fixtures (`mcpTest` or `mcpWorkerTest`) will automatically start and stop an MCP server instance.

---

## Connecting AI Tools

### Claude Desktop

Add the following to your Claude Desktop MCP configuration file (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "playwright": {
      "command": "npx",
      "args": ["@playwright/mcp@latest"],
      "env": {
        "BASE_URL": "https://portalqa.isoquestonline.com"
      }
    }
  }
}
```

A ready-made version of this configuration is available at the project root: **`mcp-server.config.json`**. Copy its contents into your Claude Desktop config.

Once connected, Claude can:

- Navigate to pages in the DocuQuest portal
- Click buttons, fill forms, read text
- Take screenshots and analyze the UI
- Help you write or debug Playwright tests in real time

### Claude Code (CLI)

Claude Code reads MCP configuration from `.claude/mcp.json` or the project-level `mcp-server.config.json`. The configuration file in this repository is already compatible.

### Other MCP clients

Any tool that implements the MCP client protocol can connect. Point it to:

- **stdio transport** (default): spawn `npx @playwright/mcp@latest` as a subprocess
- **SSE transport**: connect to `http://localhost:3100` after running `npm run mcp:server`

---

## Integration with Test Execution

### MCP Fixtures

The project provides two Playwright fixture flavors in `src/mcp/mcp-fixtures.ts`:

| Fixture | Scope | Description |
|---------|-------|-------------|
| `mcpTest` | per-test | Starts a fresh MCP server for each test. Best for isolation. |
| `mcpWorkerTest` | per-worker | Shares one MCP server across all tests in a worker. More efficient. |

#### Example: per-test fixture

```ts
import { mcpTest, expect } from '../src/mcp/mcp-fixtures';

mcpTest('dashboard is accessible via MCP', async ({ page, mcpEndpoint }) => {
  // The MCP server is running -- AI agents can connect to mcpEndpoint
  console.log('MCP server available at:', mcpEndpoint);

  await page.goto('/');
  await expect(page).toHaveTitle(/DocuQuest/);
});
```

#### Example: worker-scoped fixture

```ts
import { mcpWorkerTest } from '../src/mcp/mcp-fixtures';

mcpWorkerTest('shared MCP server', async ({ page, sharedMcpEndpoint }) => {
  console.log('Shared MCP at:', sharedMcpEndpoint);
  await page.goto('/dashboard');
});
```

### Programmatic API

For advanced use cases, you can start the MCP server programmatically:

```ts
import { startMcpServer } from '../src/mcp/mcp-test-runner';

const server = await startMcpServer({
  browser: 'chromium',
  headless: false,      // headed mode for visual debugging
  port: 3200,
  baseUrl: 'https://portalqa.isoquestonline.com',
  viewportWidth: 1920,
  viewportHeight: 1080,
});

console.log('MCP endpoint:', server.endpoint);

// ... your test or automation logic ...

await server.stop();
```

---

## Using MCP for Test Authoring Assistance

One of the most powerful uses of MCP is **interactive test authoring**. Here is a recommended workflow:

1. Start the MCP server: `npm run mcp:server`
2. Open Claude Desktop (or another AI agent) and connect it to the MCP server.
3. Ask the AI to navigate to a specific page in the DocuQuest portal.
4. Describe what you want to test: "Write a Playwright test that verifies the document upload flow."
5. The AI will browse the page, inspect elements, identify selectors, and generate a test that follows the project's POM conventions.
6. Review the generated test, paste it into the appropriate spec file, and run it.

This approach is especially helpful for:

- Discovering correct selectors on complex pages
- Generating boilerplate POM classes for new pages
- Debugging failing tests by having the AI reproduce the steps
- Exploratory testing guided by AI analysis

---

## Configuration Options

### MCP Server CLI flags

| Flag | Default | Description |
|------|---------|-------------|
| `--browser` | `chromium` | Browser engine: `chromium`, `firefox`, or `webkit` |
| `--headless` | (off) | Run browser in headless mode |
| `--port` | (stdio) | Port for SSE transport; omit for stdio |
| `--viewport-size` | `1280x720` | Browser viewport dimensions |

### Environment variables

| Variable | Default | Description |
|----------|---------|-------------|
| `BASE_URL` | `https://portalqa.isoquestonline.com` | Application base URL |
| `MCP_ENABLED` | (unset) | Set to `true` to enable MCP fixtures in test runs |

### McpServerOptions (TypeScript)

```ts
interface McpServerOptions {
  browser?: 'chromium' | 'firefox' | 'webkit';
  headless?: boolean;
  viewportWidth?: number;
  viewportHeight?: number;
  baseUrl?: string;
  port?: number;
  extraArgs?: string[];
}
```

---

## File Overview

| File | Purpose |
|------|---------|
| `mcp-server.config.json` | MCP server config for AI tools (Claude Desktop, etc.) |
| `src/mcp/mcp-test-runner.ts` | Programmatic wrapper to start/stop the MCP server |
| `src/mcp/mcp-fixtures.ts` | Playwright test fixtures with MCP integration |
| `docs/mcp-integration.md` | This documentation file |
