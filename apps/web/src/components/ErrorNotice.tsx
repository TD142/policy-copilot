import { ApiRequestError } from "../api.ts";

const messageOf = (error: unknown) =>
  error instanceof ApiRequestError
    ? error.message
    : "Could not reach the server. Is the API running?";

export const ErrorNotice = (props: { error: unknown } | { message: string }) => (
  <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
    {"message" in props ? props.message : messageOf(props.error)}
  </p>
);
