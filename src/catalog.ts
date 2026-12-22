export const catalogDetails = {
  tadasana: { cover: 3, tags: ['Postur', 'Keseimbangan'], description: 'Mulai dari berdiri tegak, lalu ikuti arah gerak kedua lengan.' },
  vajrasana: { cover: 2, tags: ['Duduk', 'Kesadaran tubuh'], description: 'Berlatih dari posisi duduk dengan kaki lurus hingga duduk di atas tumit.' },
  bhujangasana: { cover: 2, tags: ['Dada', 'Punggung'], description: 'Dari tengkurap, angkat dada dengan tumpuan tangan sebelum kembali ke matras.' },
  marjariasana: { cover: 3, tags: ['Punggung', 'Mobilitas'], description: 'Ikuti perubahan posisi punggung saat bertumpu pada tangan dan lutut.' },
  'ardhakati-chakrasana': { cover: 3, tags: ['Sisi tubuh', 'Keseimbangan'], description: 'Angkat satu lengan dan condongkan badan bergantian ke kedua sisi.' },
  'kati-chakrasana': { cover: 1, tags: ['Rotasi', 'Postur'], description: 'Pelajari arah lengan dan putaran badan dari posisi berdiri.' },
  parvatasana: { cover: 4, tags: ['Duduk', 'Bahu'], description: 'Latih posisi lengan ke samping dan ke atas dari posisi duduk.' },
  anantasana: { cover: 2, tags: ['Sisi tubuh', 'Keseimbangan'], description: 'Berpindah posisi di matras dan latih angkatan kaki di kedua sisi.' },
  'viparita-karani': { cover: 2, tags: ['Matras', 'Panggul'], description: 'Mulai telentang sebelum mengangkat kaki dan mengubah posisi panggul.' },
  sarvangasana: { cover: 2, tags: ['Matras', 'Kontrol tubuh'], description: 'Ikuti rangkaian telentang hingga posisi tubuh dan kaki terangkat.' },
} satisfies Record<string, { cover: number; tags: string[]; description: string }>

export const orderedIds = Object.keys(catalogDetails)
export const levels = [
  { title: 'Beginner', start: 0, count: 3, badge: 'Penjaga Dasar' },
  { title: 'Intermediate', start: 3, count: 6, badge: 'Penjaga Keseimbangan' },
  { title: 'Advanced', start: 6, count: 10, badge: 'Penjaga Asana' },
]

export function detailFor(id: string) {
  return catalogDetails[id as keyof typeof catalogDetails]
}
