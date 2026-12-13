import type { EventCategory, EventStatus } from '../utils/validation';

export interface SeedEvent {
  title: string;
  description: string;
  category: EventCategory;
  posterUrl: string;
  date: string;
  startTime: string;
  endTime: string;
  venue: string;
  registrationDeadline: string;
  maxParticipants: number;
  organizer: string;
  fee: number;
  featured: boolean;
  rules: string[];
  status: EventStatus;
}

function futureDate(daysAhead: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toISOString().slice(0, 10);
}

export function getSeedEvents(): SeedEvent[] {
  return [
    {
      title: 'AetherHack 2026: Applied AI & Campus Systems',
      description:
        'A 36-hour flagship collegiate hackathon bringing together software engineers, product designers, and hardware builders to prototype tools that improve university life, sustainability, and research workflows. Mentorship pods from industry engineers run overnight with hardware kits available on check-in.',
      category: 'Hackathons',
      posterUrl: '/src/assets/images/poster_hackathon_ai_1797164382460.jpg',
      date: futureDate(14),
      startTime: '09:00',
      endTime: '21:00',
      venue: 'Turing Innovation Commons, Block C',
      registrationDeadline: futureDate(11),
      maxParticipants: 180,
      organizer: 'ACM Student Chapter',
      fee: 0,
      featured: true,
      rules: [
        'Teams of 2 to 4 currently enrolled students.',
        'All source code and hardware schematics must be created during the 36-hour sprint.',
        'Valid student ID required at Innovation Commons check-in.',
      ],
      status: 'upcoming',
    },
    {
      title: 'Autonomous Rover & Kinematics Expo',
      description:
        'Annual inter-departmental robotics showcase featuring autonomous navigation trials, 6-DOF manipulator demos, and live telemetry benchmarks. Teams present mechanical CAD assemblies, custom PCBs, and ROS2 control stacks to visiting engineering faculty.',
      category: 'Technical',
      posterUrl: '/src/assets/images/poster_robotics_expo_1797164382374.jpg',
      date: futureDate(19),
      startTime: '10:30',
      endTime: '17:00',
      venue: 'Mechatronics Fabrication Lab 204',
      registrationDeadline: futureDate(16),
      maxParticipants: 120,
      organizer: 'Robotics & Automation Society',
      fee: 0,
      featured: true,
      rules: [
        'Closed-toe footwear is mandatory inside the fabrication lab.',
        'Battery packs must pass safety inspection prior to arena runs.',
        'Open to observers and competing engineering teams.',
      ],
      status: 'upcoming',
    },
    {
      title: 'Solstice Amphitheater Acoustic & Cultural Night',
      description:
        'An open-air twilight showcase celebrating student ensembles, acoustic bands, contemporary choreography, and spoken word under the campus amphitheater canopy. Soundcheck begins at 17:00 with live performances starting at dusk.',
      category: 'Cultural',
      posterUrl: '/src/assets/images/poster_cultural_fest_1797164382531.jpg',
      date: futureDate(9),
      startTime: '18:30',
      endTime: '22:00',
      venue: 'West Quadrangle Amphitheater',
      registrationDeadline: futureDate(8),
      maxParticipants: 420,
      organizer: 'Campus Cultural Council',
      fee: 0,
      featured: true,
      rules: [
        'Doors open 30 minutes before curtain.',
        'Seating is general admission across the stone terrace.',
        'Outside amplifiers or stage rigging are not permitted.',
      ],
      status: 'upcoming',
    },
    {
      title: 'Spatial Systems & Editorial Design Workshop',
      description:
        'Hands-on studio workshop covering design systems, typographic hierarchy, and interactive spatial interfaces. Participants work through real critique rounds with senior design fellows and leave with a documented component architecture.',
      category: 'Workshops',
      posterUrl: '/src/assets/images/poster_design_summit_1797164382439.jpg',
      date: futureDate(23),
      startTime: '14:00',
      endTime: '17:30',
      venue: 'Architecture Pavilion, Gallery B',
      registrationDeadline: futureDate(20),
      maxParticipants: 60,
      organizer: 'Department of Design & Media',
      fee: 15,
      featured: false,
      rules: [
        'Bring a laptop with Figma or a modern browser installed.',
        'Prior completion of starter reading packet recommended.',
        'Certificate of participation issued to full-session attendees.',
      ],
      status: 'upcoming',
    },
    {
      title: 'Founders Horizon: Collegiate Venture Pitch Finals',
      description:
        'Eight student-founded startups present five-minute live pitches to a panel of seed-stage operators, alumni founders, and university endowment advisors for non-dilutive micro-grants and summer incubator seats.',
      category: 'Entrepreneurship',
      posterUrl: '/src/assets/images/poster_startup_pitch_1797164382114.jpg',
      date: futureDate(28),
      startTime: '16:00',
      endTime: '19:30',
      venue: 'Main Auditorium, Founders Hall',
      registrationDeadline: futureDate(25),
      maxParticipants: 260,
      organizer: 'University Entrepreneurship Cell',
      fee: 0,
      featured: true,
      rules: [
        'Audience Q&A will be moderated during the final 30 minutes.',
        'Recording of proprietary pitch decks is prohibited.',
        'Networking reception follows immediately in the atrium.',
      ],
      status: 'upcoming',
    },
    {
      title: 'Floodlight Track & Inter-College Relay Invitational',
      description:
        'Evening athletic meet featuring 100m sprints, 4x400m departmental relays, and mixed distance heats under stadium floodlights. Official electronic timing and live heat standings available trackside.',
      category: 'Sports',
      posterUrl: '/src/assets/images/poster_athletics_night_1797164382432.jpg',
      date: futureDate(12),
      startTime: '17:30',
      endTime: '21:15',
      venue: 'North Stadium Athletic Track',
      registrationDeadline: futureDate(10),
      maxParticipants: 200,
      organizer: 'Department of Athletics',
      fee: 10,
      featured: false,
      rules: [
        'Athletes must check in at the marshalling tent 25 minutes before their heat.',
        'Track spikes under 6mm only.',
        'Medical clearance on student file is required for relay entries.',
      ],
      status: 'upcoming',
    },
    {
      title: 'Distributed Consensus & Cloud Architecture Seminar',
      description:
        'Technical colloquium examining Raft consensus, multi-region replication trade-offs, and production incident postmortems led by visiting systems architects and faculty from the Distributed Systems Lab.',
      category: 'Seminars',
      posterUrl: '/src/assets/images/poster_hackathon_ai_1797164382460.jpg',
      date: futureDate(32),
      startTime: '11:00',
      endTime: '13:00',
      venue: 'Computer Science Lecture Hall 101',
      registrationDeadline: futureDate(30),
      maxParticipants: 140,
      organizer: 'Systems Research Collective',
      fee: 0,
      featured: false,
      rules: [
        'Open to undergraduate and graduate students across STEM departments.',
        'Slides and reading references will be shared with registered attendees.',
      ],
      status: 'upcoming',
    },
    {
      title: 'Late-Night Electronic & Indie Ensemble Showcase',
      description:
        'Curated student-produced music night pairing modular synthesizer live sets with three campus indie bands. Features custom architectural lighting design by the Theater & Stagecraft Guild.',
      category: 'Music and Entertainment',
      posterUrl: '/src/assets/images/poster_cultural_fest_1797164382531.jpg',
      date: futureDate(21),
      startTime: '20:00',
      endTime: '23:30',
      venue: 'Student Union Performance Hall',
      registrationDeadline: futureDate(19),
      maxParticipants: 300,
      organizer: 'Campus Radio & Sound Collective',
      fee: 12,
      featured: false,
      rules: [
        'Campus ID required for entry.',
        'Hearing protection available free at the entrance desk.',
        'No flash photography during modular synth sets.',
      ],
      status: 'upcoming',
    },
  ];
}
