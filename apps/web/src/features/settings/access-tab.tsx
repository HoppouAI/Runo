import { PeopleTab } from "./people-tab";
import type { TabProps } from "./settings-tabs";
import { SiteTab } from "./site-tab";

export function AccessTab(props: TabProps) {
  return (
    <div className="flex flex-col gap-8">
      <SiteTab {...props} />
      <PeopleTab {...props} />
    </div>
  );
}
