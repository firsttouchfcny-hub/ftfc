import ballIcon from '../assets/icons/ball.svg';
import { gameDateLines, FIELD_MAP_URL } from '../utils/gameDate';

// Which game this is: date, time and place (Figma 2699:13047).
export default function GameInfo({ gameKey }) {
  const { weekday, date } = gameDateLines(gameKey);
  return (
    <section className="game-info">
      <img src={ballIcon} alt="" />
      <h2 className="type-heading-h2" aria-label={`${weekday}, ${date}`}>{weekday}<br />{date}</h2>
      <p className="type-body-regular">
        7:00 AM <span aria-hidden="true">•</span> <a href={FIELD_MAP_URL} target="_blank" rel="noreferrer">McCarren Park</a>
      </p>
    </section>
  );
}
