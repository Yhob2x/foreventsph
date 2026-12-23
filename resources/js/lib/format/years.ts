/** "10 years in business"; null when the supplier did not say. */
export const yearsInBusiness = (years: number | null | undefined) => years ? `${years} ${years === 1 ? 'year' : 'years'} in business` : null
