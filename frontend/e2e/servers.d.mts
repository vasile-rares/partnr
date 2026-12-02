export const WEB_PORT: number;
export const GATEWAY_PORT: number;

export type E2eServer = {
  name: string;
  /** Run with node, from the frontend folder. */
  script: string;
  /** Answers (any status below 500) once the server is up. */
  url: string;
  env: Record<string, string>;
  /** Its output is not piped to the test run's. */
  quiet?: boolean;
};

export const servers: E2eServer[];
