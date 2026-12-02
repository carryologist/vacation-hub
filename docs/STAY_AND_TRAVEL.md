# Stay and travel notes

The Stay page has an **Edit stay details** form. Signed-in guests can add or remove
properties and edit descriptions, dates/times, addresses, listing links, highlights,
photo URLs, reservation numbers, registered guests, room types, maximum capacity,
and guest names. Changes are applied only when **Save stay details** succeeds.
Cancel discards edits. All existing properties are included in each save.

## Lodging API

Authenticate using `POST /api/auth/` and retain the returned session cookies.
Both lodging endpoints require those cookies:

- `GET /api/lodgings/` returns `{ "lodgings": [...] }` without other trip settings.
- `PUT /api/lodgings/` accepts the same shape and replaces the lodging list only.
  Fetch the current list first, edit it, and send the whole list back to retain
  other properties. An empty array removes all properties. Maximum: 20 properties.

Each property needs `name` and `type` (`hotel`, `airbnb`, `vrbo`, `house`, `resort`,
`hostel`, or `other`). Optional string fields are `description`, `address`,
`bookingUrl`, `checkIn`, `checkOut`, `checkInTime`, `checkOutTime`,
`reservationNumber`, `registeredGuest`, `roomType`, and `guestNames`.
`imageUrls` and `highlights` are string arrays. `maximumCapacity` is a positive
integer. Dates use `YYYY-MM-DD`; times use `HH:mm`. Image/listing URLs must be HTTP
or HTTPS. Validation errors return 400; missing authentication returns 401.

Descriptions and guest names display the same formatting as Travel Plans notes.

## Travel Plans formatting

Existing plain text remains readable with its line breaks. Notes support:

```text
## Outbound flight
**Airline:** Example Airlines
- Bring passport
- Check in online

[Airline website](https://example.com)
```

The notes toolbar inserts bold text, headings, bullets, and links. Numbered lists,
HTTP(S) links, and email addresses are also supported. HTML is never rendered.
Notes are limited to 5,000 characters. Unsupported Markdown remains plain text.

## Validation

Run `node --test tests/stay-travel.test.cjs`, `pnpm lint`, and `pnpm build`.
Google Fonts access is required for the build. In Codex Cloud, Node may need
`NODE_USE_ENV_PROXY=1`, and Turbopack may need
`NEXT_TURBOPACK_EXPERIMENTAL_USE_SYSTEM_TLS_CERTS=1` to use the managed proxy and
trusted system certificates. No TLS verification is disabled.

These changes do not migrate existing travel notes into lodging fields or change
trip data during deployment. Use the Stay editor or lodging API after deployment
to move reservation details to the property. Keep individual flight plans under
Travel Plans.
