(function () {
  const STORAGE_KEY = "magicmen-site-data-v1";

  const defaults = {
    settings: {
      brand: "MAGIC MEN",
      eyebrow: "Australia’s most talked-about live experience",
      headline: "Make it a night\nto remember.",
      intro:
        "Big energy, brilliant performers and a room full of your favourite people. We bring the celebration; you bring the crew.",
      phone: "+61 3 9123 4567",
      email: "hello@magicmen.com.au",
      heroImage:
        "https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1800&q=85",
      announcement: "The 2027 Australia tour is here — find your city",
    },
    performers: [
      {
        id: "jax",
        name: "Jax",
        label: "The showman",
        city: "Melbourne",
        rating: "4.9",
        image:
          "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=900&q=85",
      },
      {
        id: "miles",
        name: "Miles",
        label: "The smooth mover",
        city: "Sydney",
        rating: "5.0",
        image:
          "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=900&q=85",
      },
      {
        id: "leo",
        name: "Leo",
        label: "The heartbreaker",
        city: "Brisbane",
        rating: "4.9",
        image:
          "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=900&q=85",
      },
      {
        id: "noah",
        name: "Noah",
        label: "The wild card",
        city: "Perth",
        rating: "5.0",
        image:
          "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=900&q=85",
      },
    ],
    packages: [
      {
        id: "stage",
        name: "The Stage Show",
        description:
          "A full-throttle night out with world-class choreography, crowd moments and a whole lot of swagger.",
        price: "From $69",
        detail: "Live show · 90 minutes",
        icon: "✦",
        featured: false,
      },
      {
        id: "hens",
        name: "Hens Party",
        description:
          "Make the bride the star with a private performance tailored to your celebration and your crew.",
        price: "From $299",
        detail: "Private visit · Your venue",
        icon: "♡",
        featured: true,
      },
      {
        id: "private",
        name: "Private Event",
        description:
          "Birthdays, girls’ nights and big milestones — our performers bring the party straight to you.",
        price: "Let’s plan it",
        detail: "Made for your occasion",
        icon: "✳",
        featured: false,
      },
    ],
    events: [
      {
        id: "melbourne",
        date: "2027-01-16",
        city: "Melbourne",
        venue: "Forum Melbourne",
        tickets: "#book",
      },
      {
        id: "sydney",
        date: "2027-01-23",
        city: "Sydney",
        venue: "Enmore Theatre",
        tickets: "#book",
      },
      {
        id: "brisbane",
        date: "2027-01-30",
        city: "Brisbane",
        venue: "The Tivoli",
        tickets: "#book",
      },
    ],
    testimonials: [
      {
        id: "review-one",
        name: "Sophie M.",
        city: "Melbourne",
        text: "The energy was unreal from the first minute. The whole group felt included and our bride is still talking about it!",
      },
      {
        id: "review-two",
        name: "Amy R.",
        city: "Sydney",
        text: "Such a polished show and an absolute blast. The team made planning easy and gave us a night we’ll never forget.",
      },
      {
        id: "review-three",
        name: "Lauren T.",
        city: "Brisbane",
        text: "We laughed, danced and celebrated all night. The performers were so professional — could not recommend them more.",
      },
    ],
    bookings: [],
  };

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function get() {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) return clone(defaults);
      const parsed = JSON.parse(saved);
      return {
        ...clone(defaults),
        ...parsed,
        settings: { ...defaults.settings, ...(parsed.settings || {}) },
      };
    } catch (error) {
      console.error("Could not read saved site content.", error);
      return clone(defaults);
    }
  }

  function save(data) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    window.dispatchEvent(new CustomEvent("magicmen:data-updated"));
  }

  function reset() {
    window.localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new CustomEvent("magicmen:data-updated"));
    return clone(defaults);
  }

  window.MagicMenData = {
    get,
    save,
    reset,
    defaults: clone(defaults),
  };
})();
