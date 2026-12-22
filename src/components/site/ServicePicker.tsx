import { ArrowRight, Check, Clock3 } from "lucide-react";
import { money, type Category, type Service } from "@/admin/domain";
import { categories } from "./schedule";
import "./picker.css";

type Props = {
  services: Service[];
  category: Category;
  change: (id: Category) => void;
  choose: (item: Service) => void;
};

export function ServicePicker({ services, category, change, choose }: Props) {
  const groups = categories.filter((c) => services.some((s) => s.active && s.category === c.id));
  const current = groups.find((c) => c.id === category) ?? groups[0];
  if (!current) return <p>Sem serviços disponíveis no momento.</p>;
  const list = services
    .filter((s) => s.category === current.id && s.active)
    .sort((a, b) => a.price - b.price);
  return (
    <div className="lm-picker">
      <div className="lm-pick-photo">
        <img src={current.photo} alt="" />
        <span>{current.title}</span>
      </div>
      <div className="lm-options">
        <div className="lm-kinds" role="group" aria-label="Tipo de serviço">
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              aria-pressed={g === current}
              onClick={() => change(g.id)}
            >
              <img src={g.photo} alt="" />
              <span>{g.short}</span>
              {g === current && <Check size={16} />}
            </button>
          ))}
        </div>
        <div className="lm-pick-info">
          <Clock3 size={16} />
          {current.id === "natural"
            ? "Bronze natural · Chegada das 8h às 10h"
            : current.title + " · Com hora marcada"}
        </div>
        <div className="lm-choices" aria-live="polite">
          {list.map((s) => (
            <button type="button" className="bk-service" key={s.id} onClick={() => choose(s)}>
              <span>
                <b>{s.name}</b>
                <small>{s.desc}</small>
                {current.id !== "natural" && (
                  <small className="lm-duration">{s.duration} min</small>
                )}
              </span>
              <strong>{money(s.price)}</strong>
              <span className="lm-pick-go">
                Agendar <ArrowRight size={17} />
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
