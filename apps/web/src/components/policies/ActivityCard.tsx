import type { ActivityItem } from "@policy-copilot/core";
import { Link } from "react-router";
import { formatDateTime, formatRelative } from "../../format.ts";
import { useActivity } from "../../queries.ts";
import { ErrorNotice } from "../ErrorNotice.tsx";
import { Card, Flex, Heading, Text } from "../ui/index.ts";

const VERB: Record<ActivityItem["kind"], string> = {
  imported: "Imported",
  edited: "Edited",
  analysed: "Analysed",
};

const Detail = ({ item }: { item: ActivityItem }) => {
  if (item.kind !== "analysed") return null;
  return (
    <Text as="p" size="1" color="gray" className="tabular-nums">
      {item.covered} covered · {item.partial} partial ·{" "}
      <Text color={item.gaps > 0 ? "red" : undefined}>
        {item.gaps} {item.gaps === 1 ? "gap" : "gaps"}
      </Text>
    </Text>
  );
};

/** Recent imports, edits and analyses as a timeline. */
export const ActivityCard = () => {
  const activity = useActivity();
  if (activity.isError) return <ErrorNotice error={activity.error} />;
  if (!activity.data?.length) return null;

  return (
    <Card size="2">
      <Flex direction="column" gap="3">
        <Heading size="3" as="h2">
          Recent activity
        </Heading>
        <ol className="relative space-y-3 before:absolute before:top-1.5 before:bottom-1.5 before:left-[3px] before:w-px before:bg-line">
          {activity.data.map((item) => (
            <li key={`${item.kind}-${item.documentId}-${item.at}`} className="relative pl-5">
              <span
                aria-hidden
                className={`absolute top-1.5 left-0 size-[7px] rounded-full ring-2 ring-surface ${item.kind === "analysed" ? "bg-accent" : "bg-muted"}`}
              />
              <Text as="p" size="2">
                {VERB[item.kind]}{" "}
                <Link to={`/documents/${item.documentId}`} className="font-medium hover:underline">
                  {item.title}
                </Link>
              </Text>
              <Detail item={item} />
              <Text as="p" size="1" color="gray">
                <time dateTime={item.at} title={formatDateTime(item.at)}>
                  {formatRelative(item.at)}
                </time>
              </Text>
            </li>
          ))}
        </ol>
      </Flex>
    </Card>
  );
};
