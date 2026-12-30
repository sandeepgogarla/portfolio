import type { Metadata } from "next";

import { EnquiryForm } from "@/components/enquiry-form";
import { PageTitle, Section } from "@/components/section";
import { SmartLink } from "@/components/smart-link";
import { availabilityNote } from "@/lib/availability";
import { canReceiveMessages, getSite } from "@/lib/content";
import { describe } from "@/lib/metadata";

export async function generateMetadata(): Promise<Metadata> {
  const { profile, services } = await getSite();
  const offer = services.map((service) => service.title.toLowerCase()).join(", ");
  return describe({
    title: "Hire me",
    description: `Work with ${profile.name}, ${profile.role.toLowerCase()}${offer ? `: ${offer}` : ""}.`,
    path: "/hire",
  });
}

export default async function HirePage() {
  const { profile, services, testimonials } = await getSite();
  const isLooking = profile.availability !== "closed";
  const hasForm = isLooking && (await canReceiveMessages());
  const email = (
    <a href={`mailto:${profile.email}`} className="link">
      {profile.email}
    </a>
  );

  return (
    <>
      <PageTitle>Hire me</PageTitle>
      <p className="mt-4 text-lg leading-relaxed">{availabilityNote(profile)}.</p>
      {!isLooking && <p className="mt-2">For anything else, write to {email}.</p>}

      {isLooking && services.length > 0 && (
        <Section title="What I do">
          <ul className="grid gap-y-5">
            {services.map(({ title, description, price }) => (
              <li key={title}>
                <p className="flex flex-wrap items-baseline justify-between gap-x-6">
                  <span className="font-medium">{title}</span>
                  {price && <span className="text-muted">{price}</span>}
                </p>
                {description && <p className="text-muted">{description}</p>}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {testimonials.length > 0 && (
        <Section title="What clients say">
          <ul className="grid gap-y-8">
            {testimonials.map(({ quote, author, role, url }) => (
              <li key={`${author}${quote}`}>
                <figure>
                  <blockquote className="whitespace-pre-line">{quote}</blockquote>
                  <figcaption className="mt-1.5 text-muted">
                    {url ? <SmartLink href={url}>{author}</SmartLink> : author}
                    {role && `, ${role}`}
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {isLooking && (
        <Section title="Tell me about your project">
          {hasForm ? (
            <>
              <EnquiryForm services={services.map((service) => service.title)} />
              <p className="mt-6 text-muted">Or write to {email}.</p>
            </>
          ) : (
            <p>
              Write to {email} with what you have now, what you want instead, and when you need it.
            </p>
          )}
        </Section>
      )}
    </>
  );
}
