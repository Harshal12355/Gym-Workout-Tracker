import { NavLink } from "react-router-dom";
import { History } from "../history/History";
import { Records } from "../records/Records";
import { Frequency } from "../frequency/Frequency";
import { NutritionTrends } from "./NutritionTrends";
import { BodyTrends } from "./BodyTrends";

const tabs = {
  history: { to: "/history", label: "History", Page: History },
  records: { to: "/records", label: "Records", Page: Records },
  frequency: { to: "/frequency", label: "Muscles", Page: Frequency },
  nutrition: {
    to: "/report/nutrition",
    label: "Nutrition",
    Page: NutritionTrends,
  },
  body: { to: "/report/body", label: "Body", Page: BodyTrends },
};

export function Progress({
  uid,
  tab,
}: {
  uid: string;
  tab: keyof typeof tabs;
}) {
  const { Page } = tabs[tab];
  return (
    <>
      <nav className="segmented reportTabs" aria-label="Progress">
        {Object.values(tabs).map(({ to, label }) => (
          <NavLink key={to} to={to}>
            {label}
          </NavLink>
        ))}
      </nav>
      <Page uid={uid} />
    </>
  );
}
