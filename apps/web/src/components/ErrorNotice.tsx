import { ZodError } from "zod";
import { ApiRequestError } from "../api.ts";
import { Callout } from "./ui/index.ts";

const messageOf = (error: unknown) => {
  if (error instanceof ApiRequestError) return error.message;
  // The server answered, but not in the shape the shared schemas describe.
  if (error instanceof ZodError) return "The server sent a response this app doesn't understand.";
  // fetch rejects with a TypeError when the request never gets an answer.
  if (error instanceof TypeError) return "Could not reach the server. Is the API running?";
  return "Something went wrong.";
};

export const ErrorNotice = (props: { error: unknown } | { message: string }) => (
  <Callout.Root role="alert" color="red" size="1">
    <Callout.Text>{"message" in props ? props.message : messageOf(props.error)}</Callout.Text>
  </Callout.Root>
);
