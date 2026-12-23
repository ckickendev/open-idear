import type { Metadata } from "next";
import HelpHome from "./HelpHome";

export const metadata: Metadata = {
  title: "Help Center — OpenIdear",
  description:
    "Find answers to your questions and get support from the OpenIdear team.",
};

export default function HelpPage() {
  return <HelpHome />;
}
