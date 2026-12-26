import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Instagram,
  Menu,
  TreePine,
  X,
  Plus,
  MapPin,
  Expand,
  Clock3,
} from "lucide-react";
import { WhatsappIcon } from "@/components/site/WhatsappIcon";
import { Booking } from "@/components/site/Booking";
import { PixPanel, useReservations } from "@/components/site/PixPanel";
import { categories, getCatalog, whatsapp, deposit, preview } from "@/components/site/schedule";
import type { Service, Category } from "@/admin/domain";
import logo from "@/assets/studio/marca.webp";
import { HolidaySeason } from "@/components/site/HolidaySeason";
import { ServicePicker } from "@/components/site/ServicePicker";
import mayara from "@/assets/studio/mayara.webp";
import studio from "@/assets/studio/estudio.webp";
import gringo from "@/assets/studio/gringo.webp";
import { Testimonials } from "@/components/site/Testimonials";
import "./studio.css";

const links = [
  ["inicio", "Início"],
  ["servicos", "Serviços"],
  ["resultados", "Resultados"],
  ["sobre", "O estúdio"],
  ["duvidas", "Dúvidas"],
];
const instagram = "https://www.instagram.com/la_melaniina/";
const address = "Lagoa Seca, Itarema – CE";
const maps =
  "https://www.google.com/maps/search/?api=1&query=" +
  encodeURIComponent("La Melanina, " + address);
const faq = [
  [
    "Como faço para agendar?",
    "Escolha o serviço e a data. Para o bronze natural, a chegada é das 8h às 10h. Nos outros serviços, você escolhe um horário. Confira seus dados, pague o sinal e envie o comprovante pelo WhatsApp.",
  ],
  [
    "Qual é o valor do sinal?",
    "O sinal é de " +
      deposit +
      " via Pix. Você tem 3 horas a partir da reserva para pagar, voltar ao site e tocar em “Já paguei”. Depois, envie o comprovante pelo WhatsApp para conferência. Sem o aviso ou a confirmação do estúdio, a vaga é liberada automaticamente. O código Pix é fixo. Não pague depois que a reserva vencer.",
  ],
  [
    "Posso mudar o dia da sessão?",
    "Sim. Fale com o estúdio pelo WhatsApp com pelo menos 24 horas de antecedência. Em caso de cancelamento ou alteração com menos de 24 horas, o sinal não é reembolsado.",
  ],
  [
    "E se eu me atrasar?",
    "A tolerância é de 30 minutos para bronze natural e de 10 minutos para cabine. Depois disso, a sessão pode ser cancelada ou remarcada conforme a disponibilidade.",
  ],
  [
    "Onde fica o estúdio?",
    "Em Lagoa Seca, perto da Pizzaria Conterrâneo, em Itarema, Ceará. Você pode pedir a localização pelo WhatsApp.",
  ],
];
function SunMark() {
  return (
    <svg
      width="36"
      height="22"
      viewBox="0 0 40 24"
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
    >
      <path d="M1 21H39 M11 21A9 9 0 0 1 29 21" />
      {Array.from({ length: 15 }, (_, i) => (
        <path
          key={i}
          d={i % 2 ? "M20 10V6" : "M20 10V2"}
          transform={"rotate(" + (i - 7) * 12 + " 20 21)"}
        />
      ))}
    </svg>
  );
}
function Gallery() {
  const results = [...categories.slice(0, 2), { title: "Modelo gringo", photo: gringo }];
  const ref = useRef<HTMLDialogElement>(null);
  const [i, set] = useState(0);
  return (
    <section className="lm-wrap lm-section" id="resultados">
      <div className="lm-row">
        <h2>Resultados</h2>
        <a className="lm-link" target="_blank" rel="noreferrer" href={instagram}>
          <Instagram size={18} /> Instagram <ArrowUpRight size={16} />
        </a>
      </div>
      <div className="lm-grid photos">
        {results.map((item, n) => (
          <button
            key={item.title}
            onClick={() => {
              set(n);
              ref.current?.showModal();
            }}
            aria-label={"Ampliar foto de " + item.title}
          >
            <img loading="lazy" src={item.photo} alt={item.title} />
            <Expand size={19} />
          </button>
        ))}
      </div>
      <dialog
        className="lm-zoom"
        ref={ref}
        aria-label="Fotos de resultados"
        onClick={(e) => {
          if (e.target === ref.current) ref.current.close();
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") set((i + 2) % 3);
          if (e.key === "ArrowRight") set((i + 1) % 3);
        }}
      >
        <img src={results[i].photo} alt={results[i].title} loading="lazy" />
        <button
          className="lm-circle lm-close"
          aria-label="Fechar"
          onClick={() => ref.current?.close()}
        >
          <X />
        </button>
        <div className="lm-between">
          <button className="lm-circle" onClick={() => set((i + 2) % 3)} aria-label="Foto anterior">
            <ArrowLeft />
          </button>
          {results[i].title}
          <button className="lm-circle" onClick={() => set((i + 1) % 3)} aria-label="Próxima foto">
            <ArrowRight />
          </button>
        </div>
      </dialog>
    </section>
  );
}
export function Index() {
  const reservations = useReservations();
  const [menu, setMenu] = useState(false);
  const festive = new Date().getMonth() >= 10;
  const [category, setCategory] = useState<Category>("natural");
  const [booking, open] = useState<Service | "picker" | null>(null);
  const [compact, setCompact] = useState(false);
  const catalog = useQuery({
    queryKey: ["studio-catalog"],
    queryFn: getCatalog,
    refetchInterval: preview || booking ? false : 30000,
    refetchOnWindowFocus: !booking,
    retry: 1,
  });
  const services = catalog.data?.services.filter((s) => s.active) ?? [];
  useEffect(() => {
    const scroll = () => setCompact(window.scrollY > 80);
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(false);
    };
    scroll();
    window.addEventListener("scroll", scroll);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("keydown", escape);
    };
  }, []);
  const book = (service?: Service) => {
    setMenu(false);
    open(service ?? "picker");
  };
  const bookButton = (
    <button className="lm-pill" onClick={() => book()}>
      <CalendarDays size={19} /> Agendar horário
    </button>
  );
  return (
    <div className="lm">
      <header className={"lm-head" + (compact || menu ? " solid" : "") + (menu ? " expanded" : "")}>
        <div className="lm-wrap lm-between">
          <a href="#inicio" onClick={() => setMenu(false)}>
            <img className="lm-logo" src={logo} alt="La Melanina" />
          </a>
          <nav id="lm-nav" aria-label="Navegação principal">
            {links.map(([id, text]) => (
              <a key={id} href={"#" + id} onClick={() => setMenu(false)}>
                {text}
              </a>
            ))}
            <a href="#contato" onClick={() => setMenu(false)}>
              Contato
            </a>
          </nav>
          <div className="lm-links">
            {compact ? (
              bookButton
            ) : (
              <a className="lm-pill outline-btn" href={whatsapp} target="_blank" rel="noreferrer">
                <WhatsappIcon width={19} height={19} />
                WhatsApp
              </a>
            )}
            <button
              className="lm-toggle"
              aria-label={menu ? "Fechar menu" : "Abrir menu"}
              aria-controls="lm-nav"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      {menu && (
        <button className="lm-shade" aria-label="Fechar navegação" onClick={() => setMenu(false)} />
      )}
      <main>
        <section id="inicio" className="lm-hero">
          <img
            className="lm-cover"
            src={mayara}
            fetchPriority="high"
            alt="Mayara no estúdio La Melanina"
          />
          {festive && <HolidaySeason />}
          <div className="lm-wrap lm-stage">
            <div className="lm-copy">
              <div className="lm-eyebrow">
                <SunMark />
                Estúdio de bronzeamento
              </div>
              <h1>
                Conheça a<br />
                La Melanina.
              </h1>
              <div className="lm-actions">
                {bookButton}
                <a href="#servicos">
                  Ver serviços <ArrowDown size={17} />
                </a>
              </div>
            </div>
            <div className="lm-between lm-controls">
              <span>
                <MapPin size={17} />
                Itarema, CE
              </span>
              {festive && (
                <span className="lm-greeting">
                  <TreePine size={19} />
                  Feliz Natal!
                </span>
              )}
            </div>
          </div>
        </section>
        <section id="servicos" className="lm-wrap lm-section">
          <div className="lm-row" id="agendar">
            <h2>Escolha seu serviço</h2>
            <a className="lm-link" href={whatsapp} target="_blank" rel="noreferrer">
              <WhatsappIcon width={18} height={18} />
              Tirar dúvidas
            </a>
          </div>
          {!catalog.data ? (
            catalog.isError ? (
              <button onClick={() => catalog.refetch()}>
                Não foi possível carregar os serviços. Tentar novamente.
              </button>
            ) : (
              <p>Carregando serviços…</p>
            )
          ) : (
            <ServicePicker
              services={services}
              category={category}
              change={setCategory}
              choose={book}
            />
          )}
        </section>
        <section id="sobre" className="lm-about">
          <img loading="lazy" src={mayara} alt="Mayara, da La Melanina" />
          <div>
            <SunMark />
            <h2>O estúdio</h2>
            <p>
              Há seis anos, a La Melanina recebe mulheres em Itarema para sessões de bronzeamento e
              cuidados com a pele.
            </p>
            <p>
              Na dúvida entre o bronze natural e a cabine? Converse com a Mayara para conhecer as
              opções antes de agendar.
            </p>
            <a className="lm-link" href={whatsapp} target="_blank" rel="noreferrer">
              <WhatsappIcon width={19} height={19} /> Falar com a Mayara <ArrowUpRight size={17} />
            </a>
          </div>
        </section>
        <Gallery />
        <Testimonials />
        <section id="duvidas" className="lm-faq lm-wrap lm-section">
          <div>
            <h2>Dúvidas frequentes</h2>
            {bookButton}
          </div>
          <div>
            {faq.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <Plus size={20} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer id="contato">
        <div className="lm-wrap">
          <div className="lm-contact">
            <img src={studio} alt="Recepção La Melanina" loading="lazy" />
            <div>
              <h2>Venha nos visitar</h2>
              <a target="_blank" rel="noreferrer" href={maps}>
                <MapPin size={19} />
                {address} <ArrowUpRight size={16} />
              </a>
              <p>Próximo à Pizzaria Conterrâneo</p>
              <span>
                <Clock3 size={18} />
                Atendimento com hora marcada
              </span>
              <div className="lm-actions">
                <a href={whatsapp} rel="noreferrer" target="_blank">
                  <WhatsappIcon width={19} height={19} /> (88) 9624-1621
                </a>
                <a href={instagram} rel="noreferrer" target="_blank">
                  <Instagram size={18} /> @la_melaniina
                </a>
              </div>
            </div>
          </div>
          <div className="lm-between lm-credits">
            <img className="lm-logo" alt="La Melanina" src={logo} />
            <span>© {new Date().getFullYear()} La Melanina</span>
            <a href="https://www.instagram.com/mateusalves.dev/" target="_blank" rel="noreferrer">
              Desenvolvido por Mateus Alves
            </a>
          </div>
        </div>
      </footer>
      {booking && (
        <Booking
          initial={booking === "picker" ? undefined : booking}
          category={category}
          changeCategory={setCategory}
          catalog={catalog.data}
          error={catalog.isError}
          retry={() => catalog.refetch()}
          close={() => open(null)}
          checkout={(session, data) => {
            open(null);
            reservations.start(session, data);
          }}
        />
      )}
      <div className="pix-tray">
        {reservations.sessions.map((session) => (
          <PixPanel
            key={session.token}
            session={session}
            visible={session.token === reservations.opened}
            show={() => reservations.setOpened(session.token)}
            hide={() => reservations.setOpened(null)}
            dismiss={() => reservations.remove(session.token)}
            rebook={() => {
              reservations.remove(session.token);
              book();
            }}
          />
        ))}
      </div>
    </div>
  );
}
