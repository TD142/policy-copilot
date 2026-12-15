import type { CoverageRow } from "../../analysis.ts";
import { useState } from "react";
import { Link } from "react-router";
import { Button, Flex, Text } from "../ui/index.ts";

/** Lists longer than this show the first ones and a button for the rest. */
const SHOWN = 2;

const LinkList = ({
  ids,
  titles,
  notes = new Map(),
}: {
  ids: readonly string[];
  titles: ReadonlyMap<string, string>;
  notes?: ReadonlyMap<string, string>;
}) => {
  const [all, setAll] = useState(false);
  const visible = all || ids.length <= SHOWN + 1 ? ids : ids.slice(0, SHOWN);
  return (
    <>
      {visible.map((id, i) => (
        <span key={id}>
          {i > 0 && ", "}
          <Link to={`/documents/${id}`} className="text-accent hover:underline">
            {titles.get(id) ?? "Untitled"}
          </Link>
          {notes.get(id) && <span className="text-muted"> ({notes.get(id)})</span>}
        </span>
      ))}
      {visible.length < ids.length && (
        <Button size="1" variant="ghost" ml="2" onClick={() => setAll(true)}>
          +{ids.length - visible.length} more
        </Button>
      )}
    </>
  );
};

/** The policies that cover a control, then those whose analysis says it is missing. */
export const PolicyLinks = ({
  row,
  titles,
}: {
  row: CoverageRow;
  titles: ReadonlyMap<string, string>;
}) => {
  if (row.coveredBy.length === 0 && row.gapIn.length === 0) return <Text color="gray">–</Text>;
  const partial = new Map(
    row.coveredBy.filter((c) => c.coverage === "partial").map((c) => [c.documentId, "partial"]),
  );
  return (
    <Flex direction="column" gap="1">
      {row.coveredBy.length > 0 && (
        <Text size="2">
          <LinkList ids={row.coveredBy.map((c) => c.documentId)} titles={titles} notes={partial} />
        </Text>
      )}
      {row.gapIn.length > 0 && (
        <Text size="2">
          <Text color="gray">Missing from </Text>
          <LinkList ids={row.gapIn} titles={titles} />
        </Text>
      )}
    </Flex>
  );
};
