import './Rules.css';
import calendarIcon from '../assets/icons/calendar.svg';
import locationIcon from '../assets/icons/location.svg';
import rollCallIcon from '../assets/icons/roll-call.svg';
import clockIcon from '../assets/icons/clock.svg';
import dropIcon from '../assets/icons/strike-drop.svg';
import noShowIcon from '../assets/icons/strike-noshow.svg';
import studsIcon from '../assets/icons/strike-studs.svg';
import plusOneIcon from '../assets/icons/strike-plusone.svg';
import { FIELD_MAP_URL } from '../utils/gameDate';

// Ban length for the 1st, 2nd, 3rd… strike
const BANS = ['1 week', '2 weeks', '4 weeks', '8 weeks', 'Rest of the year'];

const ADMINS = ['Sam', 'Elle', 'Mikey', 'Colver', 'Keith', 'Eddie', 'Felipe', 'Euan', 'Cris'];

// The Rules screen (Figma 2965:5407).
export default function Rules() {
  return (
    <div className="rules">
      <h1 className="type-heading-h2">Rules &amp; Code of conduct</h1>

      <section>
        <h2 className="type-title-bold">Schedule &amp; location</h2>
        <ul>
          <Item icon={calendarIcon} detail="Sometimes weekends too">Monday – Friday 7:00 AM</Item>
          <Item icon={locationIcon} detail="776 Lorimer St, Brooklyn, NY 11222">
            <a href={FIELD_MAP_URL} target="_blank" rel="noreferrer">McCarren Park Track</a>
          </Item>
        </ul>
      </section>

      <section>
        <h2 className="type-title-bold">Roll call</h2>
        <ul className="rules-lined">
          <Item icon={rollCallIcon}>Opens at <strong>3 PM</strong> the day before</Item>
          <Item icon={clockIcon}>Drop deadline at <strong>9 PM</strong> the night before</Item>
        </ul>
      </section>

      <section>
        <h2 className="type-title-bold">What results in a strike?</h2>
        <ul className="rules-lined">
          <Item icon={dropIcon} detail="At 9 PM or later or the morning of the game.">Dropping out late</Item>
          <Item icon={noShowIcon}>No-show or arriving late disrupting play</Item>
          <Item icon={studsIcon}>Playing with studs (Dangerous play)</Item>
          <Item icon={plusOneIcon}>Your +1 commits any of the above</Item>
        </ul>
        <p className="rules-note">
          <strong>Feeling sick?</strong> Contact an admin ASAP. You’ll receive a 1-week ban, but no strike added.
        </p>
      </section>

      <section>
        <h2 className="type-title-bold">Strike consequences</h2>
        <table className="rules-bans">
          <thead>
            <tr><th scope="col">Strike count</th><th scope="col">Ban length</th></tr>
          </thead>
          <tbody>
            {BANS.map((ban, i) => (
              <tr key={ban}>
                <th scope="row">{i + 1}<span aria-hidden="true"> - <span>{Array(i + 1).fill('❌').join(' ')}</span></span></th>
                <td>{ban}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="type-small-regular">Strikes reset every January 1st.</p>
      </section>

      <section>
        <h2 className="type-title-bold">Emergency contacts (Admins)</h2>
        <p className="rules-contacts type-body-regular">{ADMINS.join(', ')}</p>
      </section>
    </div>
  );
}

function Item({ icon, detail, children }) {
  return (
    <li>
      <img src={icon} alt="" />
      <div className="type-body-regular">
        {children}
        {detail && <p className="rules-detail type-small-regular">{detail}</p>}
      </div>
    </li>
  );
}
