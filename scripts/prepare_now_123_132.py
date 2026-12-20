"""Append the verified December Topps NOW WWE checklist (no collector writes)."""
import json
from pathlib import Path
from catalogue_io import load_catalogue, save_catalogue
from prepare_october_catalogue_update import insert_guarded

ROOT = Path(__file__).resolve().parents[1]
SID = '2026-topps-now-wwe'
SRC = ROOT / 'sources/topps-now-2025-2026/2026-12-21-now-123-132.json'
SQL = ROOT / 'supabase/corrections/2026-12-21-now-123-132.sql'
REGULAR = [('Gold Foil', 50), ('Orange Foil', 25), ('Black Foil', 10), ('Red Foil', 5), ('FoilFractor', 1)]
POSTER = [('Rainbow Foil Short Print', None), ('Gold Super Short Print', 26)]


def records():
    evidence = json.loads(SRC.read_text())
    cards, variants, sources = [], [], []
    for order, item in enumerate(evidence['additions'], 146):
        num, name = item['number'], item['subject']
        subset, group, foils = ('Regular', 'BASE', REGULAR) if num.isdigit() else ('Event poster', 'POSTER', POSTER)
        cid = f'2026-TNWWE-{group}-{num}'
        notes = ('Official Topps product listing. Physical card-back code not inspected. '
                 + (f'Published base print run: {item["printRun"]:,}. ' if item['printRun'] else 'Base print run not verified. ')
                 + ('Rainbow Foil quantity not published. ' if group == 'POSTER' else '')
                 + (item.get('extra', '') + ' ' if item.get('extra') else '')
                 + 'Conditional Chrome/Opal editions excluded.')
        cards.append(dict(id=cid, set_id=SID, checklist_order=order, category='Base', subset_code=group,
                          card_number=num, display_name=name, subject_1=name, subject_2=None,
                          roster=None, rookie=False, parallel_group=group, image_status='Missing',
                          pricing_status='Unpriced', source_url=item['source'], notes=notes))
        for label, cap in [('Checklist identity', None)] + foils:
            suffix = 'IDENTITY' if label == 'Checklist identity' else label.upper().replace(' ', '-')
            variants.append(dict(id=f'{cid}-{suffix}', set_id=SID, card_id=cid,
                                 variant_order=237 + len(variants), subset=subset, card_number=num,
                                 display_name=name, parallel=label, serial_cap=cap,
                                 serial_exact=('1/1' if cap == 1 else f'/{cap}') if cap else None,
                                 exclusive_note=None,
                                 numbering_note=('Card-specific Topps listing names this foil and serial cap.' if cap
                                                 else 'Topps confirms Rainbow Foil; quantity not published.' if label != 'Checklist identity'
                                                 else 'Checklist identity; print run is not a serial cap.'),
                                 verification_status='Official Topps product listing'))
        sources.append(dict(id=cid+'-SOURCE', set_id=SID, source='Topps official product page',
                            purpose=f'Card {num} identity and advertised editions', url=item['source'], notes=notes))
    return cards, variants, sources


def static_rows(cards):
    return [dict(id=c['id'], setId=SID, order=c['checklist_order'], number=c['card_number'],
                 name=c['display_name'], subject2=None, category='Base',
                 subset='Regular' if c['subset_code'] == 'BASE' else 'Event poster',
                 subsetCode=c['subset_code'], roster=None, rookie='No', parallelGroup=c['subset_code']) for c in cards]


def generate_sql():
    cards, variants, sources = records()
    assert (len(cards), len(variants), len(sources)) == (12, 66, 12)
    catalogue_tables = ['catalogue_sets', 'catalogue_subsets', 'catalogue_cards', 'catalogue_variants',
                        'catalogue_sources', 'catalogue_parallel_rules']
    protected = ['collection_items', 'reference_images']
    tables = catalogue_tables + protected

    def projection(table):
        if table == 'catalogue_sets':
            return f"case when t.id='{SID}' then to_jsonb(t)-'card_count'-'variant_count'-'updated_at' else to_jsonb(t) end"
        if table == 'catalogue_subsets':
            return f"case when t.set_id='{SID}' and t.subset_code in ('BASE','POSTER') then to_jsonb(t)-'card_count' else to_jsonb(t) end"
        return 'to_jsonb(t)'

    sql = ["-- Verified Topps NOW WWE December additions; guarded, catalogue-only.",
           "begin isolation level repeatable read;", "set local lock_timeout='5s';",
           'lock table '+','.join('public.'+t for t in catalogue_tables)+' in share row exclusive mode;']
    for table in tables:
        sql.append(f'create temporary table before_{table} on commit drop as select {projection(table)} as row from public.{table} t;')
    def literals(values):
        return ','.join("'" + value + "'" for value in values)
    ids = literals([c['id'] for c in cards])
    numbers = literals([c['card_number'] for c in cards])
    vids = literals([v['id'] for v in variants])
    sql.append(f"""do $$ begin
      if not exists (select 1 from public.catalogue_sets s where s.id='{SID}'
        and (s.card_count,s.variant_count) in ((145,236),(157,302))
        and s.card_count=(select count(*) from public.catalogue_cards where set_id=s.id)
        and s.variant_count=(select count(*) from public.catalogue_variants where set_id=s.id))
      or exists(select 1 from public.catalogue_cards where set_id='{SID}' and
             (card_number in ({numbers}) or checklist_order between 146 and 157) and id not in ({ids}))
      or exists(select 1 from public.catalogue_variants where set_id='{SID}' and
             variant_order between 237 and 302 and id not in ({vids}))
      then raise exception 'Unexpected annual NOW baseline'; end if;
    end $$;""")
    for table, rows in [('catalogue_cards', cards), ('catalogue_variants', variants), ('catalogue_sources', sources)]:
        sql.append(insert_guarded(table, rows))
    sql.append(f"""update public.catalogue_subsets set card_count=132 where set_id='{SID}' and subset_code='BASE' and card_count=122;
    update public.catalogue_subsets set card_count=19 where set_id='{SID}' and subset_code='POSTER' and card_count=17;
    update public.catalogue_sets set card_count=157,variant_count=302,updated_at=now() where id='{SID}' and (card_count,variant_count)=(145,236);
    do $$ begin
      if (select count(*) from public.catalogue_cards where set_id='{SID}')<>157
      or (select count(*) from public.catalogue_variants where set_id='{SID}')<>302
      or (select count(*) from public.catalogue_cards where set_id='{SID}' and subset_code='BASE')<>132
      or (select count(*) from public.catalogue_cards where set_id='{SID}' and subset_code='POSTER')<>19
      or (select count(*) from public.catalogue_sources where set_id='{SID}' and id in ({literals([s['id'] for s in sources])}))<>12
      or not exists(select 1 from public.catalogue_subsets where set_id='{SID}' and subset_code='BASE' and card_count=132)
      or not exists(select 1 from public.catalogue_subsets where set_id='{SID}' and subset_code='POSTER' and card_count=19)
      or not exists(select 1 from public.catalogue_sets where id='{SID}' and card_count=157 and variant_count=302)
      then raise exception 'Annual NOW count validation failed'; end if;
    end $$;""")
    for table in tables:
        proj = projection(table)
        sql.append(f"do $$ begin if exists(select row from before_{table} except all select {proj} from public.{table} t) then raise exception 'Existing {table} rows changed'; end if; end $$;")
        if table not in ('catalogue_cards', 'catalogue_variants', 'catalogue_sources'):
            sql.append(f"do $$ begin if exists(select {proj} from public.{table} t except all select row from before_{table}) then raise exception 'Unexpected {table} rows'; end if; end $$;")
    sql.append("select 'NOW December verified' as result;\ncommit;")
    return '\n'.join(sql)+'\n'


def main():
    catalogue = load_catalogue()
    cards, _, _ = records()
    rows = static_rows(cards)
    item = next(s for s in catalogue['sets'] if s['id'] == SID)
    existing = [c for c in catalogue['cards'] if c['setId'] == SID]
    if existing[-len(rows):] != rows:
        assert len(existing) == item['cardCount'] == 145 and existing[-1]['number'] == 'WG26'
        assert not ({c['number'] for c in existing} & {c['number'] for c in rows})
        catalogue['cards'].extend(rows)
        item['cardCount'] += len(rows)
        for subset in item['subsets']:
            subset['count'] += sum(c['subsetCode'] == subset['code'] for c in rows)
        save_catalogue(catalogue)
    SQL.write_text(generate_sql())


if __name__ == '__main__':
    main()
