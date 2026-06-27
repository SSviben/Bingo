declare module '@toolbox-sdk/core' {
  export class ToolboxClient {
    constructor(url: string);
    loadToolset(name?: string): Promise<ToolboxSdkTool[]>;
  }

  interface ToolboxSdkTool {
    (callArguments?: Record<string, unknown>): Promise<string>;
    toolName: string;
    description: string;
  }
}
