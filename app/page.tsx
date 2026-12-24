import React from "react";
import Snowfall from "@/components/Snowfall";
import ScratchCard from "@/components/ScratchCard";
import BgMusic from "@/components/BgMusic";
import Image from "next/image";

const Home = () => {
  return (
    <main className="relative flex min-h-screen items-center justify-center p-4">
      <div className="absolute top-5 left-1/2 -translate-x-1/2">
      <Image src="/savoire-logo.jpeg" alt="Savoire Logo" width={150} height={50} className="rounded-2xl" /> 
      </div>
      <Snowfall />
      <BgMusic />
      <ScratchCard />
    </main>
  );
};

export default Home;
