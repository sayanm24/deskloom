import { useApp } from "./store";
import { invoke } from "../lib/api";
import { Group, Switch } from "./ui";
import { Pet } from "./PetPanel";
import { Pointers } from "./PointerPanel";

export function Extras() {
  const { cfg, save } = useApp(), e = cfg.extras;
  return <>
    <Pet />
    <Pointers />
    <Group title="Taskbar">
      <Switch label="Scroll on the taskbar to change volume" on={e.taskbarVolume} set={(v) => save((x) => { x.extras.taskbarVolume = v; })} />
      <Switch label="Double-click empty taskbar to hide desktop icons" on={e.taskbarIcons} set={(v) => save((x) => { x.extras.taskbarIcons = v; })} />
      <div className="row"><button onClick={() => invoke("control", { action: "icons" })}>Show or hide icons now</button></div>
    </Group>
  </>;
}
