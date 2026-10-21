import { Outlet } from "react-router";
import { IsolationBanner } from "../components/common/IsolationBanner.tsx";

export function Layout() {
  return (
    <>
      <IsolationBanner />
      <Outlet />
    </>
  );
}
