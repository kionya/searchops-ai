-- 고운몸 최신 소식지(/landing)의 검색 제외(noindex)는 의도된 설정이다(원장 확인 2026-12-25).
-- [의도한 설정이에요] 버튼이 넣는 것과 같은 키. 크롤 시작 주소(Site.domain)와 www 형태를 함께 넣는다.
UPDATE "Site"
SET "ignoredIssueKeys" = ARRAY(
  SELECT DISTINCT unnest(
    "ignoredIssueKeys" || ARRAY[
      'NOINDEX_ON_IMPORTANT_PAGE|https://www.gowoonmom.co.kr/landing',
      'NOINDEX_ON_IMPORTANT_PAGE|https://' || "domain" || '/landing'
    ]
  )
)
WHERE "domain" IN ('gowoonmom.co.kr', 'www.gowoonmom.co.kr');
