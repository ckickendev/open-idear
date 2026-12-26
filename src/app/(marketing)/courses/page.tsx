import type { Metadata } from "next";
import CoursesLanding from "./CoursesLanding";
import { getCourses } from "./getCourses";

export const metadata: Metadata = {
  title: "Online Courses | OpenIdear",
  description:
    "Video courses you can follow at your own pace, with free sample lessons and AI help inside each lesson.",
};

export default async function CoursesPage() {
  return <CoursesLanding courses={await getCourses()} />;
}
