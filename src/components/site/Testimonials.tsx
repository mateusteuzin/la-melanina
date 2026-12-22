import { useState } from "react";
import { ArrowLeft, ArrowRight, Star } from "lucide-react";
const items = [
  {
    name: "Juliana A.",
    text: "Atendimento incrível e bronze perfeito! Me senti muito bem cuidada e o resultado ficou maravilhoso. Super recomendo!",
  },
  {
    name: "Samila A.",
    text: "O resultado ficou natural, uniforme e lindo. Amei! Já virei cliente fiel.",
  },
  {
    name: "Carla D.",
    text: "Ambiente maravilhoso, confortável e muito profissional. Me senti em casa!",
  },
  {
    name: "Mariana S.",
    text: "Melhor bronzeamento que já fiz! Pele iluminada, sem manchas e com resultado impecável.",
  },
];

export function Testimonials() {
  const [index, setIndex] = useState(0);
  const review = items[index];
  return (
    <section className="lm-quotes lm-wrap" aria-label="Depoimentos de clientes">
      <button
        className="lm-circle"
        aria-label="Depoimento anterior"
        onClick={() => setIndex((index + items.length - 1) % items.length)}
      >
        <ArrowLeft />
      </button>
      <figure aria-live="polite">
        <div aria-label="5 estrelas">
          {Array.from({ length: 5 }, (_, i) => (
            <Star key={i} size={16} fill="currentColor" />
          ))}
        </div>
        <blockquote>“{review.text}”</blockquote>
        <figcaption>{review.name}</figcaption>
      </figure>
      <button
        className="lm-circle"
        aria-label="Próximo depoimento"
        onClick={() => setIndex((index + 1) % items.length)}
      >
        <ArrowRight />
      </button>
    </section>
  );
}
