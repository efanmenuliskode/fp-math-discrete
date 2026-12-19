export interface DataQuote {
  text: string;
  author: string;
}

export const DATA_STATISTICS_QUOTES: DataQuote[] = [
  {
    text: 'In God we trust. All others must bring data.',
    author: 'W. Edwards Deming',
  },
  {
    text: 'All models are wrong, but some are useful.',
    author: 'George E. P. Box',
  },
  {
    text: 'The best thing about being a statistician is that you get to play in everyone’s backyard.',
    author: 'John W. Tukey',
  },
  {
    text: 'Without data, you’re just another person with an opinion.',
    author: 'W. Edwards Deming',
  },
  {
    text: 'The goal is to turn data into information, and information into insight.',
    author: 'Carly Fiorina',
  },
  {
    text: 'The numbers have no way of speaking for themselves. We speak for them. We imbue them with meaning.',
    author: 'Nate Silver',
  },
  {
    text: 'To call in the statistician after the experiment is done may be no more than asking him to perform a post-mortem examination.',
    author: 'Ronald A. Fisher',
  },
  {
    text: 'Statistical thinking will one day be as necessary for efficient citizenship as the ability to read and write.',
    author: 'H. G. Wells',
  },
  {
    text: 'The greatest value of a picture is when it forces us to notice what we never expected to see.',
    author: 'John W. Tukey',
  },
  {
    text: 'Data is a precious thing and will last longer than the systems themselves.',
    author: 'Tim Berners-Lee',
  },
  {
    text: 'Above all else show the data.',
    author: 'Edward R. Tufte',
  },
  {
    text: 'The world cannot be understood without numbers. And it cannot be understood with numbers alone.',
    author: 'Hans Rosling',
  },
  {
    text: 'To understand God’s thoughts we must study statistics, for these are the measure of His purpose.',
    author: 'Florence Nightingale',
  },
  {
    text: 'The ability to take data—to be able to understand it, to process it, to extract value from it, to visualize it, to communicate it—is going to be a hugely important skill.',
    author: 'Hal Varian',
  },
  {
    text: 'Far better an approximate answer to the right question than an exact answer to the wrong question.',
    author: 'John W. Tukey',
  },
  {
    text: 'Theory of probability is at bottom only common sense reduced to calculus.',
    author: 'Pierre-Simon Laplace',
  },
  {
    text: 'It is a capital mistake to theorize before one has data. Insensibly one begins to twist facts to suit theories.',
    author: 'Arthur Conan Doyle',
  },
  {
    text: 'Whenever you can, count.',
    author: 'Francis Galton',
  },
  {
    text: 'More data beats clever algorithms, but better data beats more data.',
    author: 'Peter Norvig',
  },
  {
    text: 'Without big data analytics, companies are blind and deaf, wandering out onto the web like deer on a freeway.',
    author: 'Geoffrey Moore',
  },
  {
    text: 'We are drowning in information, but starved for knowledge.',
    author: 'John Naisbitt',
  },
  {
    text: 'Data are just summaries of thousands of stories—tell a few of those stories to help make the data meaningful.',
    author: 'Chip & Dan Heath',
  },
  {
    text: 'Algorithms are opinions embedded in code.',
    author: 'Cathy O’Neil',
  },
  {
    text: 'Tidy datasets are all alike, but every messy dataset is messy in its own way.',
    author: 'Hadley Wickham',
  },
  {
    text: 'Nothing in life is to be feared, it is only to be understood. Now is the time to understand more, so that we may fear less.',
    author: 'Marie Curie',
  },
  {
    text: 'The first principle is that you must not fool yourself—and you are the easiest person to fool.',
    author: 'Richard P. Feynman',
  },
  {
    text: 'Extraordinary claims require extraordinary evidence.',
    author: 'Carl Sagan',
  },
  {
    text: 'It is better to be roughly right than precisely wrong.',
    author: 'John Maynard Keynes',
  },
  {
    text: 'Information is the resolution of uncertainty.',
    author: 'Claude E. Shannon',
  },
  {
    text: 'Measure what is measurable, and make measurable what is not so.',
    author: 'Galileo Galilei',
  },
  {
    text: 'Data really powers everything that we do.',
    author: 'Jeff Weiner',
  },
  {
    text: 'If you torture the data long enough, it will confess.',
    author: 'Ronald H. Coase',
  },
  {
    text: 'Graphical excellence is that which gives to the viewer the greatest number of ideas in the shortest time with the least ink in the smallest space.',
    author: 'Edward R. Tufte',
  },
  {
    text: 'Statistics is the grammar of science.',
    author: 'Karl Pearson',
  },
  {
    text: 'Data is the new oil.',
    author: 'Clive Humby',
  },
  {
    text: 'Hiding within those mounds of data is knowledge that could change the life of a patient, or change the world.',
    author: 'Atul Butte',
  },
];

export function formatQuote(quote: DataQuote): string {
  return `“${quote.text}” — ${quote.author}`;
}

let remainingIndices: number[] = [];

function refillDeck(): void {
  remainingIndices = DATA_STATISTICS_QUOTES.map((_, idx) => idx);
  for (let i = remainingIndices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [remainingIndices[i], remainingIndices[j]] = [remainingIndices[j], remainingIndices[i]];
  }
}

/**
 * Returns a fresh formatted quote without repeating until the full deck is exhausted,
 * and always distinct from `currentFormatted`.
 */
export function getNextDataQuote(currentFormatted?: string): string {
  if (remainingIndices.length === 0) {
    refillDeck();
  }
  let idx = remainingIndices.pop()!;
  let candidate = formatQuote(DATA_STATISTICS_QUOTES[idx]);

  if (currentFormatted && candidate === currentFormatted && DATA_STATISTICS_QUOTES.length > 1) {
    if (remainingIndices.length === 0) {
      refillDeck();
    }
    const altIdx = remainingIndices.pop()!;
    remainingIndices.unshift(idx);
    idx = altIdx;
    candidate = formatQuote(DATA_STATISTICS_QUOTES[idx]);
  }

  return candidate;
}

export function getInitialDataQuote(): string {
  return formatQuote(DATA_STATISTICS_QUOTES[0]);
}
