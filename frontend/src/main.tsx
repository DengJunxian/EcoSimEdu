import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { CourseMap } from "./CourseMap";
import { StudentNotes } from "./StudentNotes";
import { classrooms, hasClassroom, studentOrigin } from "./classroom-routes.ts";
import { courseById } from "./curriculum.ts";
import "./styles.css";

const query = new URLSearchParams(location.search);
const id = query.get("lesson");
const Classroom = hasClassroom(id) ? lazy(classrooms[id]) : null;
const Guide = lazy(() => import("./FirstLessonGuide"));
const origin = studentOrigin(import.meta.env.VITE_LEGACY_ORIGIN);
const notes = query.get("view") === "notes";
const guide = query.get("view") === "guide";
const title = guide ? "第一次上课 · 使用指南" : notes ? "实验笔记" : Classroom && id ? courseById[id]?.title ?? "示范课堂" : "经济课程地图";
document.title = `${title} · EcoSimEdu`;

createRoot(document.getElementById("root")!).render(
  <Suspense fallback={<main className="shell lesson-shell"><p role="status">正在打开页面…</p></main>}>
    {guide ? <Guide/> : notes ? <StudentNotes legacyOrigin={origin} id={query.get("note")}/> :
      Classroom ? <Classroom/> : <CourseMap legacyOrigin={origin}/>}
  </Suspense>,
);
