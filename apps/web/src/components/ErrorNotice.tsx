import { ZodError } from "zod";
import { ApiRequestError } from "../api.ts";

const messageOf = (error: unknown) => {
  if (error instanceof ApiRequestError) return error.message;
  // The server answered, but not in the shape the shared schemas describe.
  if (error instanceof ZodError) return "The server sent a response this app doesn't understand.";
  // fetch rejects with a TypeError when the request never gets an answer.
  if (error instanceof TypeError) return "Could not reach the server. Is the API running?";
  return "Something went wrong.";
};

export const ErrorNotice = (props: { error: unknown } | { message: string }) => (
  <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
    {"message" in props ? props.message : messageOf(props.error)}
  </p>
);
