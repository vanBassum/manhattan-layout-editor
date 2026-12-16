# Manhattan Layout Editor

Design Manhattan-style (dead-bug, laser-cut island) circuit boards together with an AI assistant.

This repository is being rebuilt: a .NET backend that holds the projects and all the rules, an MCP
server to design with, and a React viewer.

## The old editor

The browser editor with simulation is kept at the tag
[`editor-v1`](https://github.com/vanBassum/manhattan-layout-editor/tree/editor-v1) and stays online at
https://vanbassum.github.io/manhattan-layout-editor/. Its MCP server runs from that tag:

```
claude mcp add manhattan -- npx -y github:vanBassum/manhattan-layout-editor#editor-v1
```
