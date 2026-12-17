import { useEffect } from "react";
import { ArrowLeft, Server } from "lucide-react";

export const embedded = window.parent !== window && window.name === "minlab-archive";
export function hasRoomServer(project: string) {
  return embedded && window.frameElement?.getAttribute("data-servers")?.split(" ").includes(project);
}

// The full archive is also reachable directly at every original hash URL.
export function RoomLink({ project }: { project?: string }) {
  useEffect(() => {
    if (!embedded || project) return;
    function onEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented || event.repeat ||
          document.querySelector('dialog[open], [role="dialog"]:not([hidden])')) return;
      event.preventDefault();
      window.parent.postMessage({ type: "minlab-room" }, location.origin);
    }
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [project]);
  const room = import.meta.env.BASE_URL + "server-room/index.html";
  const url = project ? room + "?server=" + encodeURIComponent(project) : room + "?room";
  return (
    <a className="room-link" href={url} onClick={(e) => {
      if (!embedded || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      window.parent.postMessage({type:"minlab-room", project}, location.origin);
    }}>
      {project ? <Server size={15} /> : <ArrowLeft size={15} />}
      {project ? "서버로 이동" : embedded ? "돌아가기" : "장비실"}
    </a>
  );
}
