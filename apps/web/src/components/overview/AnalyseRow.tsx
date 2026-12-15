import type { Coverage } from "@policy-copilot/core";
import { Link } from "react-router";
import { useAnalyseDocument } from "../../queries.ts";
import { ErrorNotice } from "../ErrorNotice.tsx";
import { Button, Flex, Text } from "../ui/index.ts";

/** A policy that needs analysing again, with the button to do it. */
export const AnalyseRow = ({ policy }: { policy: Coverage["policies"][number] }) => {
  const analyse = useAnalyseDocument(policy.id);
  return (
    <li className="space-y-1.5">
      <Flex justify="between" align="center" gap="3">
        <div className="min-w-0">
          <Link
            to={`/documents/${policy.id}`}
            className="block truncate text-sm font-medium hover:underline"
          >
            {policy.title}
          </Link>
          <Text size="1" color="gray">
            {policy.analysis === "none" ? "Not analysed yet" : "Edited since its analysis"}
          </Text>
        </div>
        <Button
          size="1"
          variant="soft"
          loading={analyse.isPending}
          onClick={() => analyse.mutate()}
        >
          Analyse
        </Button>
      </Flex>
      {analyse.isError && <ErrorNotice error={analyse.error} />}
    </li>
  );
};
